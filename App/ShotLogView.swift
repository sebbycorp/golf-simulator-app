import SwiftUI

struct ShotLogView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Saved shots")
                .font(.largeTitle.weight(.semibold))

            if session.shots.isEmpty {
                Text("Shots stay on this phone. Hit a ball or tap Demo Shot and the flight will show up here.")
                    .foregroundStyle(Theme.muted)
                Spacer()
            } else {
                List(session.shots) { shot in
                    Button {
                        session.open(shot)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(shot.club.displayName) · \(Int(shot.carryYards.rounded())) carry · \(Int(shot.totalYards.rounded())) total")
                                .foregroundStyle(Theme.ink)
                            Text("\(Int(shot.ballSpeedMph.rounded())) mph · \(shot.surface.rawValue)")
                                .font(.footnote)
                                .foregroundStyle(Theme.muted)
                        }
                    }
                    .listRowBackground(Theme.panel)
                }
                .scrollContentBackground(.hidden)
            }

            Button("Dispersion") {
                session.screen = .stats
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(Theme.action)

            Button("Back") {
                session.screen = .ready
                session.camera.armHandsFree()
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(Theme.ink)
        }
        .padding(24)
        .onAppear { session.refreshLog() }
    }
}
