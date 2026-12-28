import GolfCore
import SwiftUI

struct CourseView: View {
    @EnvironmentObject private var session: SessionModel
    @State private var showCallout = false

    var body: some View {
        ZStack {
            Theme.comicSky.ignoresSafeArea()

            if let result = session.result {
                RangeSceneView(
                    result: result,
                    pinYards: pinTarget,
                    flightNonce: session.flightNonce
                ) {
                    withAnimation(.spring(response: 0.38, dampingFraction: 0.62)) {
                        showCallout = true
                    }
                    session.flightLanded()
                }
                .ignoresSafeArea()

                VStack(spacing: 12) {
                    HStack {
                        ComicBadge(text: session.shotSession.counterBadge, fill: Theme.comicPaper)
                        if session.usedEstimate {
                            ComicBadge(text: "ESTIMATED", fill: Theme.comicPaper)
                        }
                        Spacer()
                        if showCallout {
                            ComicBadge(text: session.lastCallout.isEmpty ? ShotCallout.banner(result: result) : session.lastCallout)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 12)

                    if session.shotSession.phase == .placeNewBall {
                        ComicBadge(text: "PLACE A NEW BALL DOWN", fill: Theme.comicGold)
                            .padding(.horizontal, 16)
                    }

                    Spacer()

                    statsGrid(result)

                    if session.autoReadyEnabled, !session.holdResult {
                        countdownBar
                    }

                    HStack(spacing: 12) {
                        Button {
                            session.nextShot()
                        } label: {
                            Text("NEXT SHOT")
                                .font(.system(size: 24, weight: .black, design: .rounded))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 16)
                                .background(Theme.comicGold, in: Capsule())
                                .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 4))
                                .foregroundStyle(Theme.comicInk)
                        }

                        Button {
                            session.replayFlight()
                        } label: {
                            Text("REPLAY")
                                .font(.system(size: 18, weight: .black, design: .rounded))
                                .padding(.horizontal, 18)
                                .padding(.vertical, 16)
                                .background(Theme.comicPaper, in: Capsule())
                                .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 3))
                                .foregroundStyle(Theme.comicInk)
                        }
                    }

                    HStack {
                        Button(session.holdResult ? "HOLDING" : "TAP TO HOLD") {
                            session.holdOnResult()
                        }
                        Spacer()
                        Toggle("Auto-Ready", isOn: $session.autoReadyEnabled)
                            .labelsHidden()
                        Text("AUTO")
                            .font(.caption.weight(.black))
                        Spacer()
                        Button("ADJUST") {
                            session.holdOnResult()
                            session.screen = .adjust
                        }
                    }
                    .font(.subheadline.weight(.black))
                    .foregroundStyle(Theme.comicInk)
                    .padding(.horizontal, 6)
                }
                .padding(16)
            }
        }
        .onAppear { showCallout = false }
        .onChange(of: session.flightNonce) { _, _ in
            showCallout = false
        }
        .onTapGesture {
            session.holdOnResult()
        }
    }

    private var pinTarget: Double {
        session.playMode == .closestToPin ? session.closestRound.shots.last?.targetYards ?? 152 : 152
    }

    private func statsGrid(_ result: FlightResult) -> some View {
        let apexFeet = result.apexYards * 3
        return VStack(spacing: 8) {
            HStack(spacing: 8) {
                hudBadge("CARRY", "\(Int(result.carryYards.rounded()))", "YD")
                hudBadge("TOTAL", "\(Int(result.totalYards.rounded()))", "YD")
            }
            HStack(spacing: 8) {
                hudBadge("BALL SPEED", "\(Int((session.confirmedInput?.ballSpeedMph ?? 0).rounded()))", "MPH")
                hudBadge("APEX", "\(Int(apexFeet.rounded()))", "FT")
                hudBadge("LAUNCH", String(format: "%.0f", session.confirmedInput?.launchAngleDegrees ?? 0), "DEG")
            }
        }
    }

    private func hudBadge(_ label: String, _ value: String, _ unit: String) -> some View {
        VStack(spacing: 2) {
            Text(label)
                .font(.system(size: 13, weight: .black, design: .rounded))
                .foregroundStyle(Theme.comicInk.opacity(0.75))
            Text(value)
                .font(.system(size: 36, weight: .black, design: .rounded).monospacedDigit())
                .foregroundStyle(Theme.comicInk)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            Text(unit)
                .font(.system(size: 14, weight: .black, design: .rounded))
                .foregroundStyle(Theme.comicInk)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(Theme.comicGold, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(Theme.comicInk, lineWidth: 3)
        )
        .shadow(color: Theme.comicInk.opacity(0.35), radius: 0, x: 2, y: 2)
    }

    private var countdownBar: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("NEXT BALL IN \(max(0, Int(ceil((1 - session.autoReadyProgress) * session.autoReadySeconds))))")
                .font(.system(size: 16, weight: .black, design: .rounded))
                .foregroundStyle(Theme.comicInk)
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule().fill(Theme.comicPaper)
                    Capsule()
                        .fill(Theme.comicBadge)
                        .frame(width: proxy.size.width * session.autoReadyProgress)
                }
                .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 3))
            }
            .frame(height: 16)
        }
        .padding(10)
        .background(Theme.comicGold.opacity(0.95), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
