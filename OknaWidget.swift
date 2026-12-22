import SwiftUI
import WidgetKit

struct WindowEntry: TimelineEntry {
    let date: Date
    let window: WindowSnapshot?
}

struct WindowProvider: TimelineProvider {
    func placeholder(in context: Context) -> WindowEntry {
        let now = Date()
        return WindowEntry(date: now, window: WindowSnapshot(start: now, end: now.addingTimeInterval(1800), buffer: 5))
    }
    func getSnapshot(in context: Context, completion: @escaping (WindowEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : WindowEntry(date: Date(), window: WindowSnapshot.read()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<WindowEntry>) -> Void) {
        let now = Date(), window = WindowSnapshot.read()
        var entries = [WindowEntry(date: now, window: window)]
        if let window {
            if window.start > now { entries.append(WindowEntry(date: window.start, window: window)) }
            if window.deadline > max(window.start, now) { entries.append(WindowEntry(date: window.deadline, window: nil)) }
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

@main
struct OknaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "OknaWindow", provider: WindowProvider()) { entry in
            VStack(alignment: .leading, spacing: 6) {
                Label("Окна", systemImage: "calendar").font(.caption).foregroundStyle(.secondary)
                if let w = entry.window, w.deadline > max(w.start, entry.date) {
                    if w.start > entry.date {
                        Text("Начало в \(w.start, style: .time)").font(.headline)
                    } else {
                        Text(w.deadline, style: .timer).font(.title.bold()).monospacedDigit()
                    }
                    Text("Для занятия до \(w.deadline, style: .time)").font(.caption)
                    Text("Буфер \(w.buffer) мин").font(.caption2).foregroundStyle(.secondary)
                } else {
                    Text("Открыть Окна").font(.headline)
                    Text("Обновите свободное время в приложении.").font(.caption)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Свободное окно")
        .description("Ближайшее окно из календаря с учётом буфера.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
