import SwiftUI

enum Theme {
    static let background = Color(red: 0.07, green: 0.11, blue: 0.09)
    static let panel = Color(red: 0.12, green: 0.18, blue: 0.14)
    static let ink = Color(red: 0.95, green: 0.93, blue: 0.86)
    static let muted = Color(red: 0.72, green: 0.76, blue: 0.70)
    static let fairway = Color(red: 0.27, green: 0.52, blue: 0.32)
    static let rough = Color(red: 0.16, green: 0.32, blue: 0.20)
    static let green = Color(red: 0.45, green: 0.68, blue: 0.38)
    static let bunker = Color(red: 0.82, green: 0.72, blue: 0.48)
    static let flag = Color(red: 0.86, green: 0.28, blue: 0.24)
    static let action = Color(red: 0.93, green: 0.78, blue: 0.42)
    static let warning = Color(red: 0.95, green: 0.62, blue: 0.32)

    static let comicInk = Color(red: 0.08, green: 0.07, blue: 0.10)
    static let comicSky = Color(red: 0.33, green: 0.72, blue: 0.98)
    static let comicFairway = Color(red: 0.22, green: 0.78, blue: 0.32)
    static let comicRough = Color(red: 0.10, green: 0.48, blue: 0.22)
    static let comicGreen = Color(red: 0.45, green: 0.92, blue: 0.38)
    static let comicSand = Color(red: 0.98, green: 0.82, blue: 0.38)
    static let comicGold = Color(red: 1.00, green: 0.84, blue: 0.22)
    static let comicPaper = Color(red: 1.00, green: 0.97, blue: 0.88)
    static let comicBadge = Color(red: 0.98, green: 0.28, blue: 0.32)
}

struct ComicBadge: View {
    let text: String
    var fill: Color = Theme.comicGold

    var body: some View {
        Text(text)
            .font(.system(.title2, design: .rounded).weight(.black))
            .foregroundStyle(Theme.comicInk)
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(fill, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Theme.comicInk, lineWidth: 4)
            )
            .shadow(color: Theme.comicInk.opacity(0.35), radius: 0, x: 3, y: 3)
            .accessibilityAddTraits(.isHeader)
    }
}
