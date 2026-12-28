import AVFoundation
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

                ClubPicker(club: clubBinding)

                if let clipURL = session.clipURL {
                    ReviewPlayer(
                        url: clipURL,
                        samples: session.trackedSamples,
                        frameWidth: session.trackedFrameWidth,
                        frameHeight: session.trackedFrameHeight
                    )
                        .frame(height: 260)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .stroke(Theme.comicInk, lineWidth: 3)
                        )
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
                    numberField("Spin, rpm", value: spinBinding)
                    Text("Positive direction is right of the target. Club defaults fill launch and spin; you can still edit them.")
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

    private var clubBinding: Binding<Club> {
        Binding(
            get: { session.selectedClub },
            set: { club in
                session.selectedClub = club
                session.draft?.applyClubDefaults(club)
            }
        )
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
            get: { String(format: "%.0f", session.draft?.launchAngleDegrees ?? session.selectedClub.defaultLaunchAngleDegrees) },
            set: { session.draft?.launchAngleDegrees = Double($0) ?? session.selectedClub.defaultLaunchAngleDegrees }
        )
    }

    private var spinBinding: Binding<String> {
        Binding(
            get: { String(format: "%.0f", session.draft?.spinRpm ?? session.selectedClub.defaultSpinRpm) },
            set: { session.draft?.spinRpm = Double($0) ?? session.selectedClub.defaultSpinRpm }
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

struct ReviewPlayer: View {
    let url: URL
    let samples: [BallSample]
    let frameWidth: Double
    let frameHeight: Double
    @State private var player = AVPlayer()

    var body: some View {
        ZStack {
            VideoPlayer(player: player)
            GeometryReader { proxy in
                Path { path in
                    guard samples.count >= 2, frameWidth > 0 else { return }
                    for (index, sample) in samples.enumerated() {
                        let point = CGPoint(
                            x: sample.xPixels / frameWidth * proxy.size.width,
                            y: sample.yPixels / max(frameHeight, 1) * proxy.size.height
                        )
                        if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                    }
                }
                .stroke(Theme.comicGold, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                .shadow(color: Theme.comicInk, radius: 0, x: 1, y: 1)
            }
            .allowsHitTesting(false)
        }
        .onAppear {
            player.replaceCurrentItem(with: AVPlayerItem(url: url))
            player.play()
            player.rate = 0.25
        }
        .onDisappear { player.pause() }
    }
}
