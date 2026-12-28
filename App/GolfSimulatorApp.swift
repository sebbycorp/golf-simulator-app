import SwiftUI

@main
struct GolfSimulatorApp: App {
    @StateObject private var session = SessionModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .preferredColorScheme(.dark)
                .onAppear { Feedback.prepare() }
        }
    }
}
