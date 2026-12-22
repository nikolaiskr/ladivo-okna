import Foundation
import WidgetKit

struct WindowSnapshot: Codable {
    let start: Date
    let end: Date
    let buffer: Int
    var deadline: Date { end.addingTimeInterval(-Double(buffer) * 60) }
    static let key = "calendarWindow"
    static var defaults: UserDefaults? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "OknaAppGroup") as? String else { return nil }
        return UserDefaults(suiteName: group)
    }

    static func save(_ window: WindowSnapshot?) {
        guard let defaults else { return }
        if let window, let data = try? JSONEncoder().encode(window) {
            defaults.set(data, forKey: key)
        } else {
            defaults.removeObject(forKey: key)
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "OknaWindow")
    }

    static func read() -> WindowSnapshot? {
        guard let data = defaults?.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }
}
