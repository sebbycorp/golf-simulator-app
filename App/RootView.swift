import SwiftUI

struct RootView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            switch session.screen {
            case .setup:
                SetupView()
            case .record:
                RecordView()
            case .review:
                ReviewView()
            case .result:
                CourseView()
            case .log:
                ShotLogView()
            case .stats:
                DispersionView()
            case .closestToPin:
                ClosestToPinView()
            }
        }
        .foregroundStyle(Theme.ink)
    }
}
