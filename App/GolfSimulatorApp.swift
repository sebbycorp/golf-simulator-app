import SwiftUI
import UIKit

@main
struct GolfSimulatorApp: App {
    @StateObject private var session = SessionModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .preferredColorScheme(.dark)
                .onAppear {
                    Feedback.prepare()
                    UIApplication.shared.isIdleTimerDisabled = true
                }
        }
    }
}
