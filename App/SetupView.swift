import SwiftUI

struct SetupView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text("Range Shot")
                    .font(.largeTitle.weight(.semibold))
                Text("Set the phone down the line, aimed at the ball and the net. Then hit.")
                    .font(.body)
                    .foregroundStyle(Theme.muted)
                    .fixedSize(horizontal: false, vertical: true)

                VStack(alignment: .leading, spacing: 10) {
                    guideRow("Stand the phone upright on a stable base.")
                    guideRow("Keep the ball and the net in the frame.")
                    guideRow("Tap the reticle onto the ball before you swing.")
                }
                .padding(16)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18, style: .continuous))

                VStack(alignment: .leading, spacing: 8) {
                    Text("Club")
                        .font(.headline)
                    ClubPicker(club: $session.selectedClub)
                    Text("\(session.selectedClub.displayName) starts at \(Int(session.selectedClub.defaultLaunchAngleDegrees))° and \(Int(session.selectedClub.defaultSpinRpm)) rpm.")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Camera to ball")
                        .font(.headline)
                    Text("\(Int(session.cameraDistanceFeet)) feet")
                        .font(.title.monospacedDigit())
                    Slider(value: $session.cameraDistanceFeet, in: 4...20, step: 1)
                        .tint(Theme.action)
                    Text("This distance turns the ball’s path in the video into speed.")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                }

                Toggle("Hands-free bay mode", isOn: $session.handsFreeEnabled)
                    .tint(Theme.action)

                Button {
                    session.playMode = .range
                    Task { await session.openCamera() }
                } label: {
                    Text("Open the range")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(Theme.action, in: Capsule())
                        .foregroundStyle(Theme.background)
                }

                Button {
                    session.startClosestToPin()
                    Task { await session.openCamera() }
                } label: {
                    Text("Closest to the pin")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(Theme.panel, in: Capsule())
                        .overlay(Capsule().stroke(Theme.comicGold, lineWidth: 2))
                }

                HStack {
                    Button("Saved shots") {
                        session.refreshLog()
                        session.screen = .log
                    }
                    Spacer()
                    Button("Dispersion") {
                        session.refreshLog()
                        session.screen = .stats
                    }
                }
                .foregroundStyle(Theme.ink)
            }
            .padding(24)
        }
    }

    private func guideRow(_ text: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Circle()
                .fill(Theme.action)
                .frame(width: 7, height: 7)
                .padding(.top, 6)
            Text(text)
                .foregroundStyle(Theme.ink)
        }
    }
}
