/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import UIKit
import UniformTypeIdentifiers

final class ShareController: UIViewController, UIDocumentPickerDelegate {
    private let label = UILabel()
    private let save = UIButton(type: .system)
    private var source: URL?
    private var task: URLSessionDownloadTask?
    private var folder: URL?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        label.numberOfLines = 5
        label.text = Local.text("share")
        save.setTitle(Local.text("save"), for: .normal)
        save.isEnabled = false
        save.addTarget(self, action: #selector(download), for: .touchUpInside)
        let cancel = UIButton(type: .system)
        cancel.setTitle(Local.text("close"), for: .normal)
        cancel.addTarget(self, action: #selector(finish), for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [label, save, cancel])
        stack.axis = .vertical
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24)
        ])
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        for provider in items.flatMap({ $0.attachments ?? [] }) {
            for type in [UTType.url, UTType.plainText] where provider.hasItemConformingToTypeIdentifier(type.identifier) {
                provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { value, _ in
                    let text = value as? String ?? ""
                    let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)
                    let link = value as? URL ?? detector?.firstMatch(in: text, range: NSRange(text.startIndex..., in: text))?.url
                    guard let url = link, url.scheme == "https", url.host != nil, url.user == nil else { return }
                    DispatchQueue.main.async {
                        self.source = url
                        self.label.text = url.absoluteString
                        self.save.isEnabled = true
                    }
                }
                return
            }
        }
    }

    @objc private func download() {
        guard let url = source else { return }
        save.isEnabled = false
        label.text = Local.text("running")
        task = URLSession(configuration: .ephemeral).downloadTask(with: url) { file, response, _ in
            do {
                guard let file = file, let http = response as? HTTPURLResponse,
                      (200...299).contains(http.statusCode), http.mimeType != "text/html" else {
                    throw URLError(.badServerResponse)
                }
                let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let name = (http.suggestedFilename ?? "download") as NSString
                let output = directory.appendingPathComponent(name.lastPathComponent)
                try FileManager.default.moveItem(at: file, to: output)
                DispatchQueue.main.async {
                    self.folder = directory
                    let picker = UIDocumentPickerViewController(forExporting: [output], asCopy: true)
                    picker.delegate = self
                    self.present(picker, animated: true)
                }
            } catch {
                DispatchQueue.main.async {
                    self.label.text = Local.text("failed")
                    self.save.isEnabled = true
                }
            }
        }
        task?.resume()
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish() }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish() }

    @objc private func finish() {
        task?.cancel()
        if let folder = folder { try? FileManager.default.removeItem(at: folder) }
        extensionContext?.completeRequest(returningItems: nil)
    }
}
