import GolfCore
import SwiftUI

struct ClubPicker: View {
    @Binding var club: Club

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Club.allCases) { option in
                    Button {
                        club = option
                    } label: {
                        Text(option.shortName)
                            .font(.headline.weight(.bold))
                            .frame(minWidth: 48, minHeight: 44)
                            .padding(.horizontal, 6)
                            .background(club == option ? Theme.comicGold : Theme.panel, in: Capsule())
                            .overlay(Capsule().stroke(Theme.comicInk, lineWidth: club == option ? 3 : 1))
                            .foregroundStyle(club == option ? Theme.comicInk : Theme.ink)
                    }
                    .accessibilityLabel(option.displayName)
                    .accessibilityAddTraits(club == option ? .isSelected : [])
                }
            }
        }
    }
}
