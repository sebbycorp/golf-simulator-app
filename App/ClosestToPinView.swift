import GolfCore
import SwiftUI

struct ClosestToPinView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Closest to the pin")
                .font(.largeTitle.weight(.semibold))

            ComicBadge(text: "\(session.closestRound.totalPoints) PTS", fill: Theme.comicGold)

            Text("Best streak \(session.closestRound.bestStreak)  ·  \(session.closestRound.shots.count) of 10 shots")
                .foregroundStyle(Theme.muted)

            if session.closestRound.shots.isEmpty {
                Text("Ten targets, rotating yardages. Stick it close to keep the streak alive.")
                    .foregroundStyle(Theme.muted)
            } else {
                List(Array(session.closestRound.shots.enumerated()), id: \.offset) { index, shot in
                    HStack {
                        Text("#\(index + 1)  \(Int(shot.targetYards)) yd")
                        Spacer()
                        Text(String(format: "%.1f yd", shot.distanceToPinYards))
                        Text("\(shot.points) pts")
                            .fontWeight(.bold)
                    }
                    .listRowBackground(Theme.panel)
                    .foregroundStyle(Theme.ink)
                }
                .scrollContentBackground(.hidden)
            }

            if !session.closestRound.isComplete {
                Button("Hit the next target") {
                    session.screen = .ready
                    session.camera.armHandsFree()
                }
                .font(.headline)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(Theme.action, in: Capsule())
                .foregroundStyle(Theme.background)
            }

            Button("Back to the range") {
                session.startRange()
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(Theme.ink)
        }
        .padding(24)
    }
}
