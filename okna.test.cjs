const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./okna.js');
const minute = 60000;
const slot = {start: 0, end: 30*minute};
const idea = (id,min,cat=2)=>({id,min,cat});

test('manual window has the chosen length and a fixed end',()=>{
  const w=M.manualWindow(1000,40);
  assert.equal(w.end-w.start,40*minute);
  assert.equal(M.availability(w,20*minute,5).end,w.end);
});
test('buffer is reserved exactly once and only whole minutes fit',()=>{
  const w=M.availability(slot,0,5);
  assert.equal(w.remaining,30); assert.equal(w.available,25);
  assert.ok(M.fits(idea('a',25),w)); assert.ok(!M.fits(idea('a',26),w));
  assert.ok(!M.fits(idea('a',25),M.availability(slot,1,5)));
});
test('zero buffer, expired intervals, future starts and excessive buffer',()=>{
  assert.equal(M.availability(slot,-minute,0).available,30);
  for(const now of [30,31,60]) assert.equal(M.availability(slot,now*minute,0).available,0);
  assert.equal(M.availability(slot,0,40).available,0);
});
test('invalid durations never enter the feed',()=>{
  for(const n of [0,-5,1.5,NaN,'5']) assert.ok(!M.fits(idea('a',n),{available:40}));
});
test('demo gaps remain stable inside an hour and move at the event boundary',()=>{
  const at=(h,m)=>new Date(2026,1,1,h,m).getTime();
  for(const m of [0,9,10,39])assert.deepEqual(M.demoWindow(at(9,m)),{start:at(9,10),end:at(9,40),next:'Созвон с командой'});
  for(const m of [40,49,50,59])assert.equal(M.demoWindow(at(23,m)).end,at(24,0));
});
test('rejects last card, survives reload and filters; new window resets exclusions',()=>{
  const ideas=[idea('a',5,0),idea('b',10),idea('long',25)];
  let h=M.reject(null,'one','a');
  h=M.reject(JSON.parse(JSON.stringify(h)),'one','b');
  h=M.reject(h,'one','a');
  assert.deepEqual(h.ids,['a','b']);
  const list=(key,filter)=>M.candidates(ideas,{available:15},filter,M.rejectionList(h,key));
  assert.deepEqual(list('one',0),[]);assert.deepEqual(list('one',-1),[]);
  assert.deepEqual(list('two',1),[ideas[1]]);
});
for (const [phrase,title,minutes,cat] of [
  ['Читать дома двадцать пять минут','Читать',25,0],
  ['Пройтись на улице полчаса','Пройтись',30,1],
  ['Рисовать 1 час и 15 минут где угодно','Рисовать',75,2],
  ['Погулять в парке на 20 минут','Погулять в парке',20,1],
  ['Вышивать четверть часа','Вышивать',15,null],
  ['Позвонить сестре','Позвонить сестре',null,null],
  ['Послушать музыку дома','Послушать музыку',null,0],
  ['Отдохнуть 1500 минут','Отдохнуть',null,null]
]) test(phrase,()=>assert.deepEqual(M.parsePhrase(phrase),{title,minutes,cat}));
test('calendar merges adjacent and overlapping events and skips expired events',()=>{
  const events=[{start:30,end:40},{start:12,end:25},{start:20,end:30},{start:1,end:3},{start:60,end:65}];
  assert.deepEqual(M.calendarWindow(events,15,100),{start:40,end:60,next:'Начало события'});
  assert.equal(M.calendarWindow(events,10,100).end,12);
});
test('calendar caps the last gap at local day end, including a fully busy day',()=>{
  assert.equal(M.calendarWindow([],90,100).end,100);
  const w=M.calendarWindow([{start:0,end:200}],90,100);
  assert.equal(w.start,100);assert.equal(M.availability(w,90,5).available,0);
});
