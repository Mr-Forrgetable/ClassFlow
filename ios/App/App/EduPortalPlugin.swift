import Foundation
import Capacitor
import UIKit
import WebKit

@objc(EduPortalPlugin)
public class EduPortalPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "EduPortalPlugin"
    public let jsName = "EduPortal"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openPortal", returnType: CAPPluginReturnPromise)
    ]

    @objc func openPortal(_ call: CAPPluginCall) {
        guard let urlStr = call.getString("url")?.trimmingCharacters(in: .whitespacesAndNewlines),
              let url = URL(string: urlStr) else {
            call.reject("Invalid URL")
            return
        }

        DispatchQueue.main.async {
            let vc = EduPortalViewController(targetURL: url) { html, cancelled in
                if cancelled {
                    call.resolve(["cancelled": true])
                } else {
                    call.resolve(["html": html ?? "", "cancelled": false])
                }
            }
            let nav = UINavigationController(rootViewController: vc)
            nav.modalPresentationStyle = .fullScreen
            self.bridge?.viewController?.present(nav, animated: true, completion: nil)
        }
    }
}

final class EduPortalViewController: UIViewController, WKNavigationDelegate {
    private let targetURL: URL
    private let completion: (String?, Bool) -> Void
    private var webView: WKWebView!

    init(targetURL: URL, completion: @escaping (String?, Bool) -> Void) {
        self.targetURL = targetURL
        self.completion = completion
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 15/255, green: 20/255, blue: 30/255, alpha: 1)
        title = "教务系统登录"

        navigationItem.leftBarButtonItem = UIBarButtonItem(
            title: "返回",
            style: .plain,
            target: self,
            action: #selector(handleCancel)
        )
        navigationItem.rightBarButtonItem = UIBarButtonItem(
            title: "提取课表",
            style: .done,
            target: self,
            action: #selector(handleExtract)
        )

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])

        webView.load(URLRequest(url: targetURL))
    }

    @objc private func handleCancel() {
        dismiss(animated: true) {
            self.completion(nil, true)
        }
    }

    @objc private func handleExtract() {
        let js = """
        (function(){
          var parts=[document.documentElement?document.documentElement.outerHTML:''];
          try{
            var frames=document.querySelectorAll('iframe,frame');
            for(var i=0;i<frames.length;i++){
              try{
                var d=frames[i].contentDocument;
                if(d&&d.documentElement){parts.push(d.documentElement.outerHTML);}
              }catch(e){}
            }
          }catch(e){}
          return parts.join('\\n<!--FRAME-->\\n');
        })()
        """
        webView.evaluateJavaScript(js) { result, _ in
            let html = result as? String ?? ""
            self.dismiss(animated: true) {
                self.completion(html, false)
            }
        }
    }
}
