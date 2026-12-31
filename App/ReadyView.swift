import GolfCore
import SwiftUI
import UIKit

struct ReadyView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        GeometryReader { proxy in
            ZStack {
                Theme.background.ignoresSafeArea()

                if session.camera.permissionDenied {
                    permissionCard
                        .padding(24)
                } else {
                    cameraStage(size: proxy.size)
                    overlayChrome
                }
            }
        }
        .onAppear {
            session.camera.reticle = session.reticle
            session.camera.hitterDirection = session.hitterDirection
        }
        .onChange(of: session.hitterDirection) { _, direction in
            session.camera.hitterDirection = direction
        }
        .onChange(of: session.ballColorMode) { _, mode in
            session.camera.colorMode = mode
        }
        .onChange(of: session.camera.lockStatus) { _, status in
            if status == .ready {
                session.markBallReady()
            }
        }
    }

    private func cameraStage(size: CGSize) -> some View {
        ZStack {
            if session.camera.cameraAvailable {
                CameraPreview(session: session.camera.session)
            } else {
                SimulatorBayBackdrop()
            }

            BallReticle(locked: session.camera.lockStatus == .ready)
                .position(
                    x: session.reticle.x * size.width,
                    y: session.reticle.y * size.height
                )

            Color.clear
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0).onEnded { value in
                        session.reticle = CGPoint(
                            x: min(max(value.location.x / size.width, 0.10), 0.90),
                            y: min(max(value.location.y / size.height, 0.18), 0.86)
                        )
                        session.camera.reticle = session.reticle
                    }
                )
        }
        .ignoresSafeArea()
    }

    private var overlayChrome: some View {
        VStack(spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("RANGE SHOT")
                        .font(.system(size: 28, weight: .black, design: .rounded))
                        .foregroundStyle(Theme.comicGold)
                        .shadow(color: Theme.comicInk, radius: 0, x: 2, y: 2)
                    Text(session.shotSession.counterBadge)
                        .font(.system(size: 20, weight: .black, design: .rounded))
                        .foregroundStyle(Theme.comicPaper)
                    Text("Side camera  ·  \(Int(session.cameraDistanceFeet)) ft")
                        .font(.headline.weight(.bold))
                        .foregroundStyle(.white)
                }
                Spacer()
                lockPill
            }

            Spacer()

            if session.playMode == .closestToPin {
                ComicBadge(text: "PIN \(Int(session.closestRound.currentTargetYards)) YD")
            }

            ClubPicker(club: $session.selectedClub)

            colorModeRow

            if !session.calibrationMessage.isEmpty {
                Text(session.calibrationMessage)
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(Theme.comicGold)
            }

            HStack(spacing: 10) {
                directionChip
                distanceChip
            }

            HStack(spacing: 12) {
                Button {
                    session.playDemoShot()
                } label: {
                    Text("DEMO SHOT")
                        .font(.system(size: 22, weight: .black, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(session.isSimulator ? Theme.comicGold : Theme.panel, in: Capsule())
                        .overlay(Capsule().stroke(Theme.comicInk, lineWidth: session.isSimulator ? 4 : 2))
                        .foregroundStyle(session.isSimulator ? Theme.comicInk : Theme.ink)
                        .shadow(color: session.isSimulator ? Theme.comicGold.opacity(0.7) : .clear, radius: 12)
                }

                Button {
                    session.tapToHit()
                } label: {
                    Text("TAP TO HIT")
                        .font(.system(size: 18, weight: .black, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(Theme.comicBadge, in: Capsule())
                        .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 3))
                        .foregroundStyle(.white)
                }
            }

            HStack {
                Button("Saved shots") {
                    session.refreshLog()
                    session.screen = .log
                }
                Spacer()
                Button("Closest to pin") {
                    session.startClosestToPin()
                }
                Spacer()
                Button("Dispersion") {
                    session.refreshLog()
                    session.screen = .stats
                }
            }
            .font(.subheadline.weight(.bold))
            .foregroundStyle(Theme.comicPaper)
        }
        .padding(.horizontal, 18)
        .padding(.top, 18)
        .padding(.bottom, 16)
    }

    private var lockPill: some View {
        Text(session.camera.lockStatus == .ready ? session.shotSession.prompt : session.camera.lockStatus.pillText)
            .font(.system(size: 18, weight: .black, design: .rounded))
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(session.camera.lockStatus == .ready ? Theme.comicGold : Color.black.opacity(0.62), in: Capsule())
            .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 3))
            .foregroundStyle(session.camera.lockStatus == .ready ? Theme.comicInk : .white)
            .accessibilityLabel(session.camera.lockStatus == .ready ? session.shotSession.prompt : session.camera.lockStatus.pillText)
    }

    private var colorModeRow: some View {
        HStack(spacing: 8) {
            ForEach(BallColorMode.allCases) { mode in
                Button {
                    session.setBallColorMode(mode)
                } label: {
                    Text(mode.displayName.uppercased())
                        .font(.system(size: 14, weight: .black, design: .rounded))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(session.ballColorMode == mode ? Theme.comicGold : Theme.panel.opacity(0.92), in: Capsule())
                        .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 2))
                        .foregroundStyle(session.ballColorMode == mode ? Theme.comicInk : Theme.comicPaper)
                }
            }
        }
    }

    private var directionChip: some View {
        Button {
            session.hitterDirection = session.hitterDirection == .leftToRight ? .rightToLeft : .leftToRight
        } label: {
            HStack {
                Image(systemName: session.hitterDirection == .leftToRight ? "arrow.right" : "arrow.left")
                Text(session.hitterDirection.shortName)
                    .font(.headline.weight(.black))
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(Theme.panel.opacity(0.92), in: Capsule())
            .overlay(Capsule().stroke(Theme.comicGold, lineWidth: 2))
            .foregroundStyle(Theme.comicGold)
        }
        .accessibilityLabel("Hitter direction \(session.hitterDirection.displayName)")
    }

    private var distanceChip: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(Int(session.cameraDistanceFeet)) FT")
                .font(.headline.weight(.black).monospacedDigit())
                .foregroundStyle(Theme.comicGold)
            Slider(value: $session.cameraDistanceFeet, in: 6...8, step: 0.5)
                .tint(Theme.comicGold)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(Theme.panel.opacity(0.92), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(Theme.comicInk, lineWidth: 2)
        )
    }

    private var permissionCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Camera access is off")
                .font(.largeTitle.weight(.black))
            Text("Range Shot needs the side camera to see the ball and read speed and launch.")
                .foregroundStyle(Theme.muted)
            Button("Open Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            .font(.headline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(Theme.comicGold, in: Capsule())
            .foregroundStyle(Theme.comicInk)

            Button("DEMO SHOT") {
                session.playDemoShot()
            }
            .font(.system(size: 22, weight: .black, design: .rounded))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(Theme.comicBadge, in: Capsule())
            .foregroundStyle(.white)
            Spacer()
        }
    }
}

struct SimulatorBayBackdrop: View {
    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Theme.comicSky, Color(red: 0.18, green: 0.55, blue: 0.28)],
                startPoint: .top,
                endPoint: .bottom
            )
            VStack(spacing: 10) {
                Text("SIMULATOR BAY")
                    .font(.system(size: 26, weight: .black, design: .rounded))
                    .foregroundStyle(Theme.comicInk)
                Text("No camera here. Demo Shot flies the comic course.")
                    .font(.headline.weight(.bold))
                    .foregroundStyle(Theme.comicInk.opacity(0.8))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 24)
            }
            .offset(y: -80)
        }
        .ignoresSafeArea()
    }
}
