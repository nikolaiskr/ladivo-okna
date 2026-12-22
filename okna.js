'use strict';

const Okna = (() => {
  const minute = 60000;

  function manualWindow(now, minutes) {
    // Match the minute precision of the timeline, including the first full minute.
    const start = Math.ceil(now / minute) * minute;
    return {start, end: start + minutes * minute};
  }

  function demoWindow(now) {
    const hour = new Date(now);
    hour.setMinutes(0, 0, 0);
    const base = hour.getTime();
    const offset = (now - base) / minute;
    const early = offset < 40;
    const start = base + (early ? 10 : 50) * minute;
    const end = base + (early ? 40 : 60) * minute;
    return {start, end, next: early ? 'Созвон с командой' : 'Разбор почты'};
  }

  // The native adapter supplies only busy intervals, in milliseconds.
  function calendarWindow(busy, now, until) {
    let start = now;
    for (const event of [...busy].sort((a,b)=>a.start-b.start)) {
      if (event.end <= start || event.end <= event.start) continue;
      if (event.start >= until) break;
      if (event.start > start) return {start, end:event.start, next:'Начало события'};
      start = Math.min(until, event.end);
    }
    return {start:Math.min(start,until), end:until, next:'Конец дня'};
  }

  function availability(window, now, buffer) {
    const start = Math.max(window.start, now);
    const deadline = window.end - buffer * minute;
    const remaining = Math.max(0, Math.floor((window.end - start) / minute));
    const available = Math.max(0, Math.floor((deadline - start) / minute));
    return {...window, start, deadline, remaining, available, buffer};
  }

  function fits(idea, window) {
    return Number.isInteger(idea.min) && idea.min > 0 && idea.min <= window.available;
  }

  function candidates(ideas, window, place, rejected) {
    return ideas.filter(idea => fits(idea, window) && !rejected.includes(idea.id)
      && (place === -1 || place === idea.cat || idea.cat === 2));
  }

  function rejectionList(history, key) {
    return history?.key === key ? history.ids : [];
  }

  function reject(history, key, id) {
    return {key, ids: [...new Set([...rejectionList(history, key), id])]};
  }

  // Parse standalone Russian time expressions. Keep unfamiliar wording for review.
  const numbers = {один:1, одну:1, одна:1, два:2, две:2, три:3, четыре:4,
    пять:5, шесть:6, семь:7, восемь:8, девять:9, десять:10, одиннадцать:11,
    двенадцать:12, тринадцать:13, четырнадцать:14, пятнадцать:15, шестнадцать:16,
    семнадцать:17, восемнадцать:18, девятнадцать:19, двадцать:20, тридцать:30,
    сорок:40, пятьдесят:50, шестьдесят:60};
  const words = Object.keys(numbers).join('|');
  const number = '(?:\\d+|(?:' + words + ')(?:\\s+(?:' + words + '))?)';
  const unit = '(час(?:а|ов)?|ч|минут(?:у|а|ы)?|мин)';
  const quantity = new RegExp('(?<![\\p{L}\\d])(' + number + ')\\s*' + unit + '(?![\\p{L}\\d])','giu');
  function parsePhrase(raw) {
    let minutes = 0, cat = null;
    const duration = /(?<![\p{L}\d])(?:полчаса|полтора\s+часа|четверть\s+часа)(?![\p{L}\d])/giu;
    let title = raw.replace(duration, match => {
      minutes += /полтора/i.test(match) ? 90 : /четверть/i.test(match) ? 15 : 30;
      return ' § ';
    }).replace(quantity, (_,value,unit) => {
      const n = /^\d+$/.test(value) ? Number(value) : value.toLowerCase().split(/\s+/).reduce((s,w)=>s+numbers[w],0);
      minutes += n * (/^ч/i.test(unit) ? 60 : 1);
      return ' § ';
    });
    title = title.replace(/(?<![\p{L}\d])(?:на\s+улице|дома|где\s+угодно)(?![\p{L}\d])/giu, match => {
      cat = /^дома$/i.test(match) ? 0 : /^на/i.test(match) ? 1 : 2;
      return ' ';
    }).replace(/(?<!\p{L})(?:на|за|примерно|около)\s+(?=§)/giu,'')
      .replace(/§\s*(?:и\s+)?(?=§)/gu,'').replace(/§/g,' ')
      .replace(/\s+/g,' ').replace(/^[\s,.:;—-]+|[\s,.:;—-]+$/g,'').trim();
    if (cat === null && /(?:^|\s)(?:в парке|в сквере|на свежем воздухе)(?=$|[\s,.!?])/iu.test(title)) cat = 1;
    return {title, minutes: minutes > 0 && minutes <= 1440 ? minutes : null, cat};
  }
  return {manualWindow, demoWindow, calendarWindow, availability, fits, candidates, reject, rejectionList, parsePhrase};
})();
if (typeof module !== 'undefined') module.exports = Okna;

