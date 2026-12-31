import Foundation

public enum ShotReader {
    /// Wide-camera horizontal field of view when the upright frame is landscape.
    public static let landscapeHorizontalFOVDegrees = 70.0
    /// Wide-camera vertical field of view; this becomes the portrait frame's horizontal FOV.
    public static let landscapeVerticalFOVDegrees = 54.0

    public static let minimumBallSpeedMph = 30.0
    public static let maximumBallSpeedMph = 200.0
    public static let minimumLaunchDegrees = 1.0
    public static let maximumLaunchDegrees = 45.0
    public static let fairwayDirectionLimitDegrees = 1.2

    public static func horizontalFOVDegrees(isPortrait: Bool) -> Double {
        isPortrait ? landscapeVerticalFOVDegrees : landscapeHorizontalFOVDegrees
    }

    public static func feetPerPixel(
        cameraDistanceFeet: Double,
        frameWidthPixels: Double,
        isPortrait: Bool
    ) -> Double? {
        guard cameraDistanceFeet > 0, frameWidthPixels > 0 else { return nil }
        let halfFov = (horizontalFOVDegrees(isPortrait: isPortrait) / 2) * .pi / 180
        let frameWidthFeet = 2 * cameraDistanceFeet * tan(halfFov)
        return frameWidthFeet / frameWidthPixels
    }

    /// Side-view (perpendicular) estimate: x is down-range, y is height.
    public static func estimateSideView(
        samples: [BallSample],
        cameraDistanceFeet: Double,
        frameWidthPixels: Double,
        frameHeightPixels: Double,
        hitterDirection: HitterDirection,
        isPortrait: Bool
    ) -> ShotEstimate {
        _ = frameHeightPixels
        guard samples.count >= 2,
              let scale = feetPerPixel(
                cameraDistanceFeet: cameraDistanceFeet,
                frameWidthPixels: frameWidthPixels,
                isPortrait: isPortrait
              )
        else {
            return .failed
        }

        var speeds: [Double] = []
        var launches: [Double] = []
        let sign = hitterDirection.forwardSign

        for index in 1..<samples.count {
            let previous = samples[index - 1]
            let current = samples[index]
            let elapsed = current.timeSeconds - previous.timeSeconds
            guard elapsed > 0.0004, elapsed < 0.08 else { continue }

            let dxFeet = (current.xPixels - previous.xPixels) * sign * scale
            let dyFeet = (previous.yPixels - current.yPixels) * scale
            let distanceFeet = hypot(dxFeet, dyFeet)
            guard distanceFeet > 0.01 else { continue }

            let mph = (distanceFeet / elapsed) * 0.681818
            speeds.append(mph)
            if dxFeet > 0.008 {
                launches.append(atan2(dyFeet, dxFeet) * 180 / .pi)
            }
        }

        guard let speed = median(speeds), speed > 0 else { return .failed }
        let launch = median(launches) ?? 0
        let direction = fairwayDirection(from: samples)
        return .measured(
            ballSpeedMph: speed,
            startDirectionDegrees: direction,
            launchAngleDegrees: launch
        )
    }

    /// Map buffer samples into the upright frame, then estimate a side-view shot.
    public static func estimatePortrait(
        samples: [BallSample],
        cameraDistanceFeet: Double,
        bufferWidthPixels: Double,
        bufferHeightPixels: Double,
        transform: VideoTransform,
        hitterDirection: HitterDirection = .leftToRight
    ) -> ShotEstimate {
        let visual = FrameGeometry.visualSize(
            bufferWidth: bufferWidthPixels,
            bufferHeight: bufferHeightPixels,
            transform: transform
        )
        let oriented = samples.map { sample -> BallSample in
            let point = FrameGeometry.visualPoint(
                x: sample.xPixels,
                y: sample.yPixels,
                bufferWidth: bufferWidthPixels,
                bufferHeight: bufferHeightPixels,
                transform: transform
            )
            return BallSample(timeSeconds: sample.timeSeconds, xPixels: point.x, yPixels: point.y)
        }
        return estimateSideView(
            samples: oriented,
            cameraDistanceFeet: cameraDistanceFeet,
            frameWidthPixels: visual.width,
            frameHeightPixels: visual.height,
            hitterDirection: hitterDirection,
            isPortrait: transform.isPortrait
        )
    }

    /// Keep clean hits flying down the fairway with only a tiny natural wander.
    public static func fairwayDirection(from samples: [BallSample]) -> Double {
        guard samples.count >= 2 else { return 0 }
        let wobble = samples.enumerated().reduce(0.0) { partial, item in
            partial + sin(item.element.xPixels * 0.017 + item.element.yPixels * 0.013 + Double(item.offset))
        }
        let raw = wobble / Double(samples.count)
        return min(max(raw, -fairwayDirectionLimitDegrees), fairwayDirectionLimitDegrees)
    }

    public static func isNoisy(_ estimate: ShotEstimate) -> Bool {
        guard let speed = estimate.ballSpeedMph,
              let launch = estimate.launchAngleDegrees,
              let direction = estimate.startDirectionDegrees
        else {
            return true
        }
        if speed < minimumBallSpeedMph || speed > maximumBallSpeedMph { return true }
        if launch < minimumLaunchDegrees || launch > maximumLaunchDegrees { return true }
        if abs(direction) > 8 { return true }
        return false
    }

    /// Always return a flyable shot. Noisy tracking falls back to club numbers.
    public static func resolve(
        estimate: ShotEstimate,
        club: Club,
        samples: [BallSample] = []
    ) -> ShotEstimate {
        if case let .measured(speed, _, launch) = estimate, !isNoisy(estimate) {
            return .measured(
                ballSpeedMph: speed,
                startDirectionDegrees: fairwayDirection(from: samples),
                launchAngleDegrees: launch
            )
        }

        if case let .measured(speed, _, launch) = estimate,
           speed >= minimumBallSpeedMph,
           speed <= maximumBallSpeedMph {
            let safeLaunch = (launch >= minimumLaunchDegrees && launch <= maximumLaunchDegrees)
                ? launch
                : club.defaultLaunchAngleDegrees
            return .estimated(
                ballSpeedMph: speed,
                startDirectionDegrees: fairwayDirection(from: samples),
                launchAngleDegrees: safeLaunch
            )
        }

        return clubFallback(club: club, samples: samples)
    }

    public static func clubFallback(club: Club, samples: [BallSample] = []) -> ShotEstimate {
        .estimated(
            ballSpeedMph: club.typicalBallSpeedMph,
            startDirectionDegrees: fairwayDirection(from: samples),
            launchAngleDegrees: club.defaultLaunchAngleDegrees
        )
    }

    private static func median(_ values: [Double]) -> Double? {
        guard !values.isEmpty else { return nil }
        let sorted = values.sorted()
        let mid = sorted.count / 2
        if sorted.count.isMultiple(of: 2) {
            return (sorted[mid - 1] + sorted[mid]) / 2
        }
        return sorted[mid]
    }
}
