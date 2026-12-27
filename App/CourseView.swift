import GolfCore
import SwiftUI

struct CourseView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Landing")
                .font(.largeTitle.weight(.semibold))

            if let result = session.result {
                CourseScene(result: result)
                    .frame(maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))

                Text("\(Int(result.carryYards.rounded())) yards")
                    .font(.system(size: 44, weight: .semibold, design: .rounded))
                Text(surfaceLine(result))
                    .font(.title3)
                    .foregroundStyle(Theme.muted)

                if let input = session.confirmedInput {
                    Text("\(Int(input.ballSpeedMph.rounded())) mph  ·  \(directionText(input.startDirectionDegrees))  ·  \(Int(input.launchAngleDegrees.rounded()))° launch")
                        .font(.subheadline)
                        .foregroundStyle(Theme.muted)
                }
            }

            Button("Hit another") {
                session.screen = .record
            }
            .font(.headline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(Theme.action, in: Capsule())
            .foregroundStyle(Theme.background)

            Button("Saved shots") {
                session.refreshLog()
                session.screen = .log
            }
            .frame(maxWidth: .infinity)
        }
        .padding(24)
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
        return "\(result.surface.rawValue.capitalized), \(side)"
    }

    private func directionText(_ degrees: Double) -> String {
        if abs(degrees) < 0.5 { return "straight" }
        return degrees > 0 ? String(format: "%.1f° right", degrees) : String(format: "%.1f° left", abs(degrees))
    }
}

struct CourseScene: View {
    let result: FlightResult

    var body: some View {
        Canvas { context, size in
            let rough = CGRect(origin: .zero, size: size)
            context.fill(Path(rough), with: .color(Theme.rough))

            let fairway = CGRect(
                x: size.width * 0.275,
                y: size.height * 0.08,
                width: size.width * 0.45,
                height: size.height * 0.84
            )
            context.fill(Path(roundedRect: fairway, cornerRadius: 28), with: .color(Theme.fairway))

            let greenCenterY = yPosition(carry: 152, height: size.height)
            let green = CGRect(x: size.width * 0.34, y: greenCenterY - 36, width: size.width * 0.32, height: 72)
            context.fill(Path(ellipseIn: green), with: .color(Theme.green))

            let bunkerCenter = CGPoint(x: xPosition(lateral: 17, width: size.width), y: yPosition(carry: 152, height: size.height))
            let bunker = CGRect(x: bunkerCenter.x - 16, y: bunkerCenter.y - 12, width: 32, height: 24)
            context.fill(Path(ellipseIn: bunker), with: .color(Theme.bunker))

            let ball = CGPoint(
                x: xPosition(lateral: result.displayLateralYards, width: size.width),
                y: yPosition(carry: result.displayCarryYards, height: size.height)
            )
            context.fill(Path(ellipseIn: CGRect(x: ball.x - 7, y: ball.y - 7, width: 14, height: 14)), with: .color(.white))
        }
        .background(Theme.rough)
        .accessibilityLabel("Course landing scene")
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
