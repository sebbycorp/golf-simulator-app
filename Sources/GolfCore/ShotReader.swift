import Foundation

public enum ShotReader {
    public static let horizontalFieldOfViewDegrees = 70.0

    public static func estimate(
        samples: [BallSample],
        cameraDistanceFeet: Double,
        frameWidthPixels: Double
    ) -> ShotEstimate {
        guard samples.count >= 2,
              cameraDistanceFeet > 0,
              frameWidthPixels > 0,
              let first = samples.first,
              let last = samples.last
        else {
            return .failed
        }

        let elapsed = last.timeSeconds - first.timeSeconds
        guard elapsed > 0 else { return .failed }

        let halfFov = (horizontalFieldOfViewDegrees / 2) * .pi / 180
        let frameWidthFeet = 2 * cameraDistanceFeet * tan(halfFov)
        let feetPerPixel = frameWidthFeet / frameWidthPixels

        let dx = (last.xPixels - first.xPixels) * feetPerPixel
        let dy = (first.yPixels - last.yPixels) * feetPerPixel
        let distanceFeet = sqrt(dx * dx + dy * dy)
        guard distanceFeet > 0 else { return .failed }

        let feetPerSecond = distanceFeet / elapsed
        let mph = feetPerSecond * 0.681818
        let direction = atan2(dx, max(dy, 0.0001)) * 180 / .pi
        return .measured(ballSpeedMph: mph, startDirectionDegrees: direction)
    }
}
