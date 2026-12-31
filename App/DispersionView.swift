import GolfCore
import SwiftUI

struct DispersionView: View {
    @EnvironmentObject private var session: SessionModel
    @State private var club: Club = .iron7

    var body: some View {
        let stats = Dispersion.stats(for: club, shots: session.shots)
        VStack(alignment: .leading, spacing: 16) {
            Text("Dispersion")
                .font(.largeTitle.weight(.semibold))
            ClubPicker(club: $club)

            DispersionPlot(points: stats.points)
                .frame(maxHeight: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .stroke(Theme.comicInk, lineWidth: 4)
                )

            if stats.shotCount == 0 {
                Text("Hit a few \(club.displayName) shots and the landing dots will show up here.")
                    .foregroundStyle(Theme.muted)
            } else {
                Text("\(stats.shotCount) shots  ·  \(Int(stats.averageCarryYards.rounded())) yd carry  ·  \(Int(stats.averageTotalYards.rounded())) yd total  ·  \(Int(stats.averageBallSpeedMph.rounded())) mph")
                    .font(.subheadline.weight(.semibold))
            }

            Button("Back") {
                session.screen = .ready
                session.camera.armHandsFree()
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(Theme.action)
        }
        .padding(24)
        .onAppear {
            session.refreshLog()
            club = session.selectedClub
        }
    }
}

struct DispersionPlot: View {
    let points: [DispersionPoint]

    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Theme.comicRough))
            let fairway = CGRect(x: size.width * 0.28, y: 12, width: size.width * 0.44, height: size.height - 24)
            context.fill(Path(roundedRect: fairway, cornerRadius: 20), with: .color(Theme.comicFairway))
            context.stroke(Path(roundedRect: fairway, cornerRadius: 20), with: .color(Theme.comicInk), lineWidth: 4)

            var line = Path()
            line.move(to: CGPoint(x: size.width / 2, y: 12))
            line.addLine(to: CGPoint(x: size.width / 2, y: size.height - 12))
            context.stroke(line, with: .color(Theme.comicGold), style: StrokeStyle(lineWidth: 3, dash: [8, 6]))

            for point in points {
                let x = xPosition(lateral: point.lateralYards, width: size.width)
                let y = yPosition(carry: point.carryYards, height: size.height)
                let rect = CGRect(x: x - 7, y: y - 7, width: 14, height: 14)
                context.fill(Path(ellipseIn: rect), with: .color(Theme.comicGold))
                context.stroke(Path(ellipseIn: rect), with: .color(Theme.comicInk), lineWidth: 3)
            }
        }
        .accessibilityLabel("Shot dispersion relative to the target line")
    }

    private func yPosition(carry: Double, height: CGFloat) -> CGFloat {
        let clamped = min(max(carry, 0), LandingMap.lengthYards)
        return height * (0.92 - (clamped / LandingMap.lengthYards) * 0.84)
    }

    private func xPosition(lateral: Double, width: CGFloat) -> CGFloat {
        let clamped = min(max(lateral, -LandingMap.widthYards / 2), LandingMap.widthYards / 2)
        return width * ((clamped + LandingMap.widthYards / 2) / LandingMap.widthYards)
    }
}
