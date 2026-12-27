import SwiftUI
import UIKit

struct RecordView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        VStack(spacing: 16) {
            if session.camera.permissionDenied {
                permissionCard
            } else {
                CameraPreview(session: session.camera.session)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(alignment: .top) {
                        Text(session.camera.statusMessage)
                            .font(.footnote.weight(.medium))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(.black.opacity(0.55), in: Capsule())
                            .padding(.top, 12)
                    }
                    .frame(maxHeight: .infinity)

                if !session.analysisMessage.isEmpty {
                    Text(session.analysisMessage)
                        .foregroundStyle(Theme.warning)
                }

                Button {
                    Task {
                        if session.camera.isRecording {
                            await session.finishRecording()
                        } else {
                            try? session.camera.startRecording()
                        }
                    }
                } label: {
                    Text(session.camera.isRecording ? "Stop and read shot" : "Record swing")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(session.camera.isRecording ? Theme.flag : Theme.action, in: Capsule())
                        .foregroundStyle(session.camera.isRecording ? Theme.ink : Theme.background)
                }

                Button("Back to setup") {
                    session.screen = .setup
                }
                .foregroundStyle(Theme.muted)
            }
        }
        .padding(20)
    }

    private var permissionCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Camera access is off")
                .font(.title2.weight(.semibold))
            Text("Range Shot needs the camera to record your swing and read the ball.")
                .foregroundStyle(Theme.muted)
            Button("Open Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            .font(.headline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(Theme.action, in: Capsule())
            .foregroundStyle(Theme.background)
            Spacer()
        }
        .padding(.top, 24)
    }
}
