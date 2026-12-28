import SwiftUI

struct RootView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            switch session.screen {
            case .ready:
                ReadyView()
            case .reading:
                readingScreen
            case .result:
                CourseView()
            case .adjust:
                ReviewView()
            case .log:
                ShotLogView()
            case .stats:
                DispersionView()
            case .closestToPin:
                ClosestToPinView()
            }
        }
        .foregroundStyle(Theme.ink)
        .task {
            await session.startSession()
        }
        .onDisappear {
            session.stopSession()
        }
    }

    private var readingScreen: some View {
        VStack(spacing: 18) {
            ComicBadge(text: "READING THE SHOT")
            Text(session.analysisMessage.isEmpty ? "Ball speed and launch coming up." : session.analysisMessage)
                .font(.title2.weight(.bold))
                .multilineTextAlignment(.center)
        }
        .padding(32)
    }
}
