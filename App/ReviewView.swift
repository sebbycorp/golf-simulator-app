import AVKit
import GolfCore
import SwiftUI

struct ReviewView: View {
    @EnvironmentObject private var session: SessionModel
    @State private var player: AVPlayer?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Confirm the shot")
                    .font(.largeTitle.weight(.semibold))

                if let clipURL = session.clipURL {
                    VideoPlayer(player: player)
                        .frame(height: 240)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .onAppear {
                            let player = AVPlayer(url: clipURL)
                            player.play()
                            player.rate = 0.25
                            self.player = player
                        }
                }

                if session.draft?.estimateFailed == true {
                    Text("The ball could not be tracked. Enter ball speed and start direction before the shot flies.")
                        .foregroundStyle(Theme.warning)
                } else if session.draft?.isOutsideNormalShot == true {
                    Text("This estimate is outside a normal shot. Correct the numbers or confirm them.")
                        .foregroundStyle(Theme.warning)
                }

                if session.analysisMessage.isEmpty, session.draft != nil {
                    numberField("Ball speed, mph", value: speedBinding)
                    numberField("Start direction, degrees", value: directionBinding)
                    numberField("Launch angle, degrees", value: launchBinding)
                    Text("Positive direction is right of the target. Launch angle starts at 18 degrees.")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                } else {
                    Text(session.analysisMessage.isEmpty ? "Reading the ball flight." : session.analysisMessage)
                        .foregroundStyle(Theme.muted)
                }

                if let saveError = session.saveError {
                    Text(saveError)
                        .foregroundStyle(Theme.warning)
                }

                Button("Fly the shot") {
                    session.confirmShot()
                }
                .font(.headline)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(session.draft?.canConfirm == true ? Theme.action : Theme.panel, in: Capsule())
                .foregroundStyle(session.draft?.canConfirm == true ? Theme.background : Theme.muted)
                .disabled(session.draft?.canConfirm != true)

                Button("Discard shot") {
                    session.discardReview()
                }
                .frame(maxWidth: .infinity)
                .foregroundStyle(Theme.muted)
            }
            .padding(24)
        }
    }

    private var speedBinding: Binding<String> {
        Binding(
            get: { session.draft?.ballSpeedMph.map { String(format: "%.0f", $0) } ?? "" },
            set: { session.draft?.ballSpeedMph = Double($0) }
        )
    }

    private var directionBinding: Binding<String> {
        Binding(
            get: { session.draft?.startDirectionDegrees.map { String(format: "%.1f", $0) } ?? "" },
            set: { session.draft?.startDirectionDegrees = Double($0) }
        )
    }

    private var launchBinding: Binding<String> {
        Binding(
            get: { String(format: "%.0f", session.draft?.launchAngleDegrees ?? 18) },
            set: { session.draft?.launchAngleDegrees = Double($0) ?? 18 }
        )
    }

    private func numberField(_ title: String, value: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline)
                .foregroundStyle(Theme.muted)
            TextField(title, text: value)
                .keyboardType(.decimalPad)
                .padding(12)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }
}
