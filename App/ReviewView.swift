import GolfCore
import SwiftUI

struct ReviewView: View {
    @EnvironmentObject private var session: SessionModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Adjust the shot")
                    .font(.system(size: 34, weight: .black, design: .rounded))

                ClubPicker(club: clubBinding)

                if session.usedEstimate {
                    ComicBadge(text: "ESTIMATED", fill: Theme.comicPaper)
                }

                numberField("Ball speed, mph", value: speedBinding)
                numberField("Launch angle, degrees", value: launchBinding)
                numberField("Start direction, degrees", value: directionBinding)

                Text("Clean side-view reads already fly. Use this only if you want to tweak the numbers.")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.muted)

                Button("Fly adjusted shot") {
                    session.applyAdjustedNumbers()
                }
                .font(.system(size: 22, weight: .black, design: .rounded))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(Theme.comicGold, in: Capsule())
                .overlay(Capsule().stroke(Theme.comicInk, lineWidth: 3))
                .foregroundStyle(Theme.comicInk)

                Button("Back to the flight") {
                    session.screen = .result
                }
                .frame(maxWidth: .infinity)
                .foregroundStyle(Theme.ink)
            }
            .padding(24)
        }
    }

    private var clubBinding: Binding<Club> {
        Binding(
            get: { session.selectedClub },
            set: { club in
                session.selectedClub = club
                session.draft?.applyClubDefaults(club)
            }
        )
    }

    private var speedBinding: Binding<String> {
        Binding(
            get: { session.draft?.ballSpeedMph.map { String(format: "%.0f", $0) } ?? "" },
            set: { session.draft?.ballSpeedMph = Double($0) }
        )
    }

    private var directionBinding: Binding<String> {
        Binding(
            get: { session.draft?.startDirectionDegrees.map { String(format: "%.1f", $0) } ?? "0" },
            set: { session.draft?.startDirectionDegrees = Double($0) }
        )
    }

    private var launchBinding: Binding<String> {
        Binding(
            get: { String(format: "%.0f", session.draft?.launchAngleDegrees ?? session.selectedClub.defaultLaunchAngleDegrees) },
            set: { session.draft?.launchAngleDegrees = Double($0) ?? session.selectedClub.defaultLaunchAngleDegrees }
        )
    }

    private func numberField(_ title: String, value: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Theme.muted)
            TextField(title, text: value)
                .keyboardType(.decimalPad)
                .padding(12)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }
}
