import SwiftUI
import UIKit

struct RecordView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        VStack(spacing: 14) {
            if session.camera.permissionDenied {
                permissionCard
            } else {
                ClubPicker(club: $session.selectedClub)

                CameraPreview(session: session.camera.session)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay {
                        GeometryReader { proxy in
                            BallReticle()
                                .position(
                                    x: session.reticle.x * proxy.size.width,
                                    y: session.reticle.y * proxy.size.height
                                )
                            Color.clear
                                .contentShape(Rectangle())
                                .gesture(
                                    DragGesture(minimumDistance: 0).onEnded { value in
                                        session.reticle = CGPoint(
                                            x: min(max(value.location.x / proxy.size.width, 0.08), 0.92),
                                            y: min(max(value.location.y / proxy.size.height, 0.08), 0.92)
                                        )
                                        session.camera.reticle = session.reticle
                                    }
                                )
                        }
                    }
                    .overlay(alignment: .top) {
                        VStack(spacing: 8) {
                            Text(session.camera.statusMessage)
                                .font(.footnote.weight(.medium))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(.black.opacity(0.55), in: Capsule())
                            Text("Tap to place the ball")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(Theme.comicGold, in: Capsule())
                                .foregroundStyle(Theme.comicInk)
                        }
                        .padding(.top, 12)
                    }
                    .overlay(
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .stroke(Theme.comicInk, lineWidth: 3)
                    )
                    .frame(maxHeight: .infinity)

                Toggle(isOn: $session.handsFreeEnabled) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Hands-free bay mode")
                            .font(.headline)
                        Text("Listens for the strike and clips the swing.")
                            .font(.caption)
                            .foregroundStyle(Theme.muted)
                    }
                }
                .tint(Theme.action)
                .onChange(of: session.handsFreeEnabled) { _, enabled in
                    session.camera.handsFreeEnabled = enabled
                    Task {
                        await session.camera.prepare()
                        if enabled {
                            session.camera.armHandsFree { url in
                                Task { await session.ingestClip(url) }
                            }
                        } else {
                            session.camera.disarmHandsFree()
                        }
                    }
                }

                if session.camera.microphoneDenied, session.handsFreeEnabled {
                    Text("Hands-free bay needs the microphone. Manual Record still works.")
                        .font(.footnote)
                        .foregroundStyle(Theme.warning)
                }

                if !session.analysisMessage.isEmpty {
                    Text(session.analysisMessage)
                        .foregroundStyle(Theme.warning)
                }

                if session.playMode == .closestToPin {
                    Text("Target \(Int(session.closestRound.currentTargetYards)) yards  ·  shot \(session.closestRound.shotIndex + 1) of 10")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.comicGold)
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
                    session.camera.disarmHandsFree()
                    session.screen = .setup
                }
                .foregroundStyle(Theme.muted)
            }
        }
        .padding(20)
        .onAppear {
            session.camera.handsFreeEnabled = session.handsFreeEnabled
            session.camera.reticle = session.reticle
        }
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
