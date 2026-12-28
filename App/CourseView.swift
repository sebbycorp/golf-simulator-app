import AVKit
import GolfCore
import SwiftUI

struct CourseView: View {
    @EnvironmentObject private var session: SessionModel
    @State private var player: AVPlayer?
    @State private var showCallout = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text(session.playMode == .closestToPin ? "Closest to the pin" : "The range")
                    .font(.largeTitle.weight(.semibold))
                Spacer()
                Button(session.showTopDown ? "3D range" : "Top-down") {
                    session.showTopDown.toggle()
                }
                .font(.headline)
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Theme.panel, in: Capsule())
            }

            if let result = session.result {
                ZStack(alignment: .top) {
                    Group {
                        if session.showTopDown {
                            CourseScene(result: result, pinYards: pinTarget)
                        } else {
                            RangeSceneView(result: result, pinYards: pinTarget) {
                                withAnimation(.spring(response: 0.38, dampingFraction: 0.62)) {
                                    showCallout = true
                                }
                            }
                        }
                    }
                    .frame(maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .stroke(Theme.comicInk, lineWidth: 4)
                    )

                    if showCallout || session.showTopDown {
                        ComicBadge(text: session.lastCallout.isEmpty ? ShotCallout.banner(result: result) : session.lastCallout)
                            .padding(.top, 16)
                    }
                }

                HStack(alignment: .firstTextBaseline, spacing: 16) {
                    stat("Carry", "\(Int(result.carryYards.rounded()))")
                    stat("Total", "\(Int(result.totalYards.rounded()))")
                    stat("Apex", "\(Int(result.apexYards.rounded()))")
                }

                Text(surfaceLine(result))
                    .font(.title3)
                    .foregroundStyle(Theme.muted)

                if session.playMode == .closestToPin, let last = session.closestRound.shots.last {
                    Text("\(String(format: "%.1f", last.distanceToPinYards)) yards from the pin  ·  \(last.points) pts  ·  streak \(session.closestRound.streak)")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Theme.comicGold)
                }

                if let clipURL = session.clipURL {
                    VideoPlayer(player: player)
                        .frame(height: 120)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .onAppear {
                            let player = AVPlayer(url: clipURL)
                            player.play()
                            self.player = player
                        }
                }
            }

            Button(session.playMode == .closestToPin && session.closestRound.isComplete ? "See the card" : "Hit another") {
                if session.playMode == .closestToPin, session.closestRound.isComplete {
                    session.screen = .closestToPin
                } else {
                    session.screen = .record
                    if session.handsFreeEnabled {
                        session.camera.armHandsFree { url in
                            Task { await session.ingestClip(url) }
                        }
                    }
                }
            }
            .font(.headline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(Theme.action, in: Capsule())
            .foregroundStyle(Theme.background)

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
        .padding(20)
        .onAppear { showCallout = session.showTopDown }
    }

    private var pinTarget: Double {
        session.playMode == .closestToPin ? session.closestRound.shots.last?.targetYards ?? 152 : 152
    }

    private func stat(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.caption.weight(.semibold))
                .foregroundStyle(Theme.muted)
            Text("\(value) yd")
                .font(.title2.weight(.bold).monospacedDigit())
        }
    }

    private func surfaceLine(_ result: FlightResult) -> String {
        let side: String
        if abs(result.lateralYards) < 1 {
            side = "on the target line"
        } else if result.lateralYards > 0 {
            side = "\(Int(result.lateralYards.rounded())) yards right"
        } else {
            side = "\(Int(abs(result.lateralYards).rounded())) yards left"
        }
        return "\(result.club.displayName) · \(result.surface.rawValue.capitalized), \(side)"
    }
}

struct CourseScene: View {
    let result: FlightResult
    var pinYards: Double = 152

    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Theme.comicSky))

            let rough = CGRect(x: 8, y: 8, width: size.width - 16, height: size.height - 16)
            context.fill(Path(roundedRect: rough, cornerRadius: 18), with: .color(Theme.comicRough))
            context.stroke(Path(roundedRect: rough, cornerRadius: 18), with: .color(Theme.comicInk), lineWidth: 5)

            let fairway = CGRect(
                x: size.width * 0.27,
                y: size.height * 0.08,
                width: size.width * 0.46,
                height: size.height * 0.84
            )
            context.fill(Path(roundedRect: fairway, cornerRadius: 28), with: .color(Theme.comicFairway))
            context.stroke(Path(roundedRect: fairway, cornerRadius: 28), with: .color(Theme.comicInk), lineWidth: 4)

            for yards in [50.0, 100.0, 150.0, 200.0, 250.0] {
                let y = yPosition(carry: yards, height: size.height)
                var line = Path()
                line.move(to: CGPoint(x: fairway.minX, y: y))
                line.addLine(to: CGPoint(x: fairway.maxX, y: y))
                context.stroke(line, with: .color(Theme.comicGold), lineWidth: 3)
                context.draw(
                    Text("\(Int(yards))").font(.caption.weight(.black)).foregroundColor(Theme.comicInk),
                    at: CGPoint(x: 28, y: y)
                )
            }

            let greenCenterY = yPosition(carry: pinYards, height: size.height)
            let green = CGRect(x: size.width * 0.34, y: greenCenterY - 36, width: size.width * 0.32, height: 72)
            context.fill(Path(ellipseIn: green), with: .color(Theme.comicGreen))
            context.stroke(Path(ellipseIn: green), with: .color(Theme.comicInk), lineWidth: 4)

            let bunkerCenter = CGPoint(x: xPosition(lateral: 17, width: size.width), y: yPosition(carry: 152, height: size.height))
            let bunker = CGRect(x: bunkerCenter.x - 18, y: bunkerCenter.y - 14, width: 36, height: 28)
            context.fill(Path(ellipseIn: bunker), with: .color(Theme.comicSand))
            context.stroke(Path(ellipseIn: bunker), with: .color(Theme.comicInk), lineWidth: 3)

            let pin = CGPoint(x: size.width * 0.5, y: greenCenterY)
            var pole = Path()
            pole.move(to: pin)
            pole.addLine(to: CGPoint(x: pin.x, y: pin.y - 22))
            context.stroke(pole, with: .color(Theme.comicInk), lineWidth: 3)
            var flag = Path()
            flag.move(to: CGPoint(x: pin.x, y: pin.y - 22))
            flag.addLine(to: CGPoint(x: pin.x + 14, y: pin.y - 16))
            flag.addLine(to: CGPoint(x: pin.x, y: pin.y - 10))
            flag.closeSubpath()
            context.fill(flag, with: .color(Theme.flag))
            context.stroke(flag, with: .color(Theme.comicInk), lineWidth: 2)

            if result.trajectory.count > 1 {
                var tracer = Path()
                for (index, point) in result.trajectory.enumerated() {
                    let p = CGPoint(
                        x: xPosition(lateral: point.lateralYards, width: size.width),
                        y: yPosition(carry: point.carryYards, height: size.height)
                    )
                    if index == 0 { tracer.move(to: p) } else { tracer.addLine(to: p) }
                }
                context.stroke(tracer, with: .color(Theme.comicInk), lineWidth: 7)
                context.stroke(tracer, with: .color(Theme.comicGold), lineWidth: 4)
            }

            let ball = CGPoint(
                x: xPosition(lateral: result.displayLateralYards, width: size.width),
                y: yPosition(carry: result.displayCarryYards, height: size.height)
            )
            let ballRect = CGRect(x: ball.x - 8, y: ball.y - 8, width: 16, height: 16)
            context.fill(Path(ellipseIn: ballRect), with: .color(.white))
            context.stroke(Path(ellipseIn: ballRect), with: .color(Theme.comicInk), lineWidth: 3)
        }
        .background(Theme.comicSky)
        .accessibilityLabel("Top-down comic landing map")
    }

    private func yPosition(carry: Double, height: CGFloat) -> CGFloat {
        let clamped = min(max(carry, 0), LandingMap.lengthYards)
        let progress = clamped / LandingMap.lengthYards
        return height * (0.92 - progress * 0.84)
    }

    private func xPosition(lateral: Double, width: CGFloat) -> CGFloat {
        let clamped = min(max(lateral, -LandingMap.widthYards / 2), LandingMap.widthYards / 2)
        let progress = (clamped + LandingMap.widthYards / 2) / LandingMap.widthYards
        return width * progress
    }
}
