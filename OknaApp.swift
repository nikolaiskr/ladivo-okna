import SwiftUI
import EventKit
import WebKit
import WidgetKit

@main
struct OknaApp: App {
    var body: some Scene {
        WindowGroup { OknaBrowser().ignoresSafeArea(.container, edges: .bottom) }
    }
}

struct OknaBrowser: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "okna")
        let view = WKWebView(frame: .zero, configuration: config)
        context.coordinator.webView = view
        view.navigationDelegate = context.coordinator
        if let page = Bundle.main.url(forResource: "index", withExtension: "html") {
            view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "okna")
    }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var webView: WKWebView?
        private let store = EKEventStore()
        private var watching = false
        private var requestID = 0

        override init() {
            super.init()
            for name in [Notification.Name.EKEventStoreChanged, UIApplication.didBecomeActiveNotification, UIApplication.significantTimeChangeNotification] {
                NotificationCenter.default.addObserver(self, selector: #selector(refresh), name: name, object: nil)
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
                  let body = message.body as? [String: Any] else { return }
            switch body["action"] as? String {
            case "calendar":
                requestID += 1
                let current = requestID
                watching = true
                Task {
                    if EKEventStore.authorizationStatus(for: .event) == .notDetermined,
                       body["prompt"] as? Bool == true {
                        _ = try? await store.requestFullAccessToEvents()
                    }
                    guard watching, current == requestID else { return }
                    sendCalendar()
                }
            case "widget":
                guard watching, let start = body["start"] as? Double, let end = body["end"] as? Double,
                      let buffer = body["buffer"] as? Int else { return }
                WindowSnapshot.save(WindowSnapshot(start: Date(timeIntervalSince1970: start / 1000),
                                                   end: Date(timeIntervalSince1970: end / 1000), buffer: buffer))
            case "clear":
                WindowSnapshot.save(nil)
            case "disconnect":
                watching = false
                requestID += 1
                WindowSnapshot.save(nil)
            default: break
            }
        }

        @objc private func refresh() {
            guard watching, EKEventStore.authorizationStatus(for: .event) != .notDetermined else { return }
            sendCalendar()
        }

        private func sendCalendar() {
            guard EKEventStore.authorizationStatus(for: .event) == .fullAccess else {
                watching = false
                WindowSnapshot.save(nil)
                deliver(["error": "Доступ к календарю закрыт. Разрешите чтение календарей в настройках iPhone и выберите источник снова."])
                return
            }
            let now = Date()
            guard let day = Calendar.current.dateInterval(of: .day, for: now) else { return }
            let query = store.predicateForEvents(withStart: now, end: day.end, calendars: nil)
            let busy = store.events(matching: query).filter {
                $0.availability != .free && $0.status != .canceled
            }.map { ["start": $0.startDate.timeIntervalSince1970 * 1000, "end": $0.endDate.timeIntervalSince1970 * 1000] }
            deliver(["busy": busy, "until": day.end.timeIntervalSince1970 * 1000])
        }

        private func deliver(_ value: [String: Any]) {
            webView?.callAsyncJavaScript("receiveCalendar(payload)", arguments: ["payload": value],
                                         in: nil, in: .page, completionHandler: nil)
        }
    }
}
