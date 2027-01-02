import UIKit
import WebKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        let bridge = CAPBridgeViewController()
        window?.rootViewController = bridge
        window?.makeKeyAndVisible()

        // Whether the iPhone shows 24-hour time, which a web page can't see (src/app/clock.js). Said before the page
        // starts, and again each time kaeji is opened, as it can be changed in Settings meanwhile.
        bridge.webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: SceneDelegate.clockScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak bridge] _ in
            bridge?.webView?.evaluateJavaScript(SceneDelegate.clockScript)
        }

        // The web view starts black, like the launch screen. Below the end of a page that shows through the keyboard,
        // so from then on it has the page's own colour, light or dark.
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardWillShowNotification, object: nil, queue: .main) { [weak bridge] _ in
            guard let webView = bridge?.webView else { return }
            webView.scrollView.backgroundColor = webView.underPageBackgroundColor
        }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    private static var clockScript: String {
        let hours = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? ""
        return "window.kaejiClock24 = \(!hours.contains("a")); window.dispatchEvent(new Event('kaejiclock')); null"
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
