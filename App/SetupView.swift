import SwiftUI

struct SetupView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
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
                guideRow("Use daylight or a bright bay. The ball has to stand out.")
            }
            .padding(16)
            .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18, style: .continuous))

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

            Spacer()

            Button {
                Task { await session.openCamera() }
            } label: {
                Text("Open camera")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 16)
                    .background(Theme.action, in: Capsule())
                    .foregroundStyle(Theme.background)
            }

            Button("Saved shots") {
                session.refreshLog()
                session.screen = .log
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(Theme.ink)
        }
        .padding(24)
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
