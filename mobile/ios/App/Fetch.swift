/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */
import SwiftUI

@main
struct Fetch: App {
    var body: some Scene {
        WindowGroup {
            VStack(spacing: 18) {
                Text("LEHA Fetch Studio").font(.title.bold())
                Text(Local.text("hint"))
            }.padding()
        }
    }
}
