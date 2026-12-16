/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */
import Foundation

enum Local {
    private static let messages: [String: String] = {
        let language = Locale.preferredLanguages.first?.hasPrefix("vi") == true ? "vi" : "en"
        guard let url = Bundle.main.url(forResource: language, withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let values = try? JSONDecoder().decode([String: String].self, from: data) else { return [:] }
        return values
    }()

    static func text(_ key: String) -> String {
        messages[key] ?? key
    }
}
