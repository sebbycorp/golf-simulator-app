import XCTest
@testable import GolfCore

final class ShotReaderTests: XCTestCase {
    func testSideViewPathProducesSpeedAndLaunchAngle() {
        // 7 ft camera, portrait 1080-wide frame. Ball travels left-to-right and rises.
        let samples = sideViewSamples(
            startX: 420,
            startY: 1400,
            dxPerFrame: 28,
            dyUpPerFrame: 9,
            frames: 8,
            dt: 1.0 / 240.0
        )
        let estimate = ShotReader.estimateSideView(
            samples: samples,
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            frameHeightPixels: 1920,
            hitterDirection: .leftToRight,
            isPortrait: true
        )
        guard case let .measured(speed, direction, launch) = estimate else {
            return XCTFail("Expected a measured side-view shot, got \(estimate)")
        }
        XCTAssertGreaterThan(speed, 30)
        XCTAssertLessThan(speed, 200)
        XCTAssertGreaterThan(launch, 8)
        XCTAssertLessThan(launch, 30)
        XCTAssertLessThanOrEqual(abs(direction), ShotReader.fairwayDirectionLimitDegrees)
    }

    func testRightToLeftUsesTheOppositeForwardAxis() {
        let samples = sideViewSamples(
            startX: 700,
            startY: 1400,
            dxPerFrame: -32,
            dyUpPerFrame: 8,
            frames: 8,
            dt: 1.0 / 240.0
        )
        let estimate = ShotReader.estimateSideView(
            samples: samples,
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            frameHeightPixels: 1920,
            hitterDirection: .rightToLeft,
            isPortrait: true
        )
        guard case let .measured(speed, _, launch) = estimate else {
            return XCTFail("Expected a measured right-to-left shot")
        }
        XCTAssertGreaterThan(speed, 30)
        XCTAssertGreaterThan(launch, 5)
    }

    func testLaunchAngleMatchesAtanOfRiseOverRun() {
        let scale = ShotReader.feetPerPixel(
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            isPortrait: true
        )!
        let dxFeet = 40 * scale
        let dyFeet = 20 * scale
        let expected = atan2(dyFeet, dxFeet) * 180 / .pi
        let samples = [
            BallSample(timeSeconds: 0, xPixels: 400, yPixels: 1200),
            BallSample(timeSeconds: 0.01, xPixels: 440, yPixels: 1180)
        ]
        let estimate = ShotReader.estimateSideView(
            samples: samples,
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            frameHeightPixels: 1920,
            hitterDirection: .leftToRight,
            isPortrait: true
        )
        guard case let .measured(_, _, launch) = estimate else {
            return XCTFail("Expected a measured launch angle")
        }
        XCTAssertEqual(launch, expected, accuracy: 0.6)
    }

    func testEmptySamplesFail() {
        let estimate = ShotReader.estimateSideView(
            samples: [],
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            frameHeightPixels: 1920,
            hitterDirection: .leftToRight,
            isPortrait: true
        )
        XCTAssertEqual(estimate, .failed)
    }

    func testSingleSampleFails() {
        let estimate = ShotReader.estimateSideView(
            samples: [BallSample(timeSeconds: 0, xPixels: 100, yPixels: 100)],
            cameraDistanceFeet: 7,
            frameWidthPixels: 1080,
            frameHeightPixels: 1920,
            hitterDirection: .leftToRight,
            isPortrait: true
        )
        XCTAssertEqual(estimate, .failed)
    }

    func testNoisyTrackingFallsBackToClubEstimate() {
        let resolved = ShotReader.resolve(estimate: .failed, club: .driver)
        guard case let .estimated(speed, direction, launch) = resolved else {
            return XCTFail("Expected a club fallback")
        }
        XCTAssertEqual(speed, Club.driver.typicalBallSpeedMph)
        XCTAssertEqual(launch, Club.driver.defaultLaunchAngleDegrees)
        XCTAssertLessThanOrEqual(abs(direction), ShotReader.fairwayDirectionLimitDegrees)
        XCTAssertTrue(resolved.isEstimated)
    }

    func testWildSpeedIsTreatedAsNoisyAndFallsBack() {
        let wild = ShotEstimate.measured(ballSpeedMph: 260, startDirectionDegrees: 0, launchAngleDegrees: 12)
        XCTAssertTrue(ShotReader.isNoisy(wild))
        let resolved = ShotReader.resolve(estimate: wild, club: .iron7)
        XCTAssertTrue(resolved.isEstimated)
        XCTAssertEqual(resolved.ballSpeedMph, Club.iron7.typicalBallSpeedMph)
    }

    func testCleanMeasuredShotStaysMeasuredAndCentered() {
        let clean = ShotEstimate.measured(ballSpeedMph: 148, startDirectionDegrees: 4, launchAngleDegrees: 12)
        let resolved = ShotReader.resolve(estimate: clean, club: .driver)
        guard case let .measured(speed, direction, launch) = resolved else {
            return XCTFail("Expected the clean measurement to survive")
        }
        XCTAssertEqual(speed, 148)
        XCTAssertEqual(launch, 12)
        XCTAssertLessThanOrEqual(abs(direction), ShotReader.fairwayDirectionLimitDegrees)
    }

    func testResolvedFallbackStillLandsOnTheFairway() {
        let resolved = ShotReader.resolve(estimate: .failed, club: .iron7)
        let input = ShotInput(
            ballSpeedMph: resolved.ballSpeedMph ?? 0,
            startDirectionDegrees: resolved.startDirectionDegrees ?? 0,
            launchAngleDegrees: resolved.launchAngleDegrees ?? 18,
            spinRpm: Club.iron7.defaultSpinRpm,
            club: .iron7
        )
        let flight = FlightModel.fly(input)
        XCTAssertGreaterThan(flight.carryYards, 80)
        XCTAssertLessThan(abs(flight.lateralYards), 18)
        XCTAssertTrue(flight.surface == .fairway || flight.surface == .green)
        XCTAssertGreaterThan(flight.apexYards, 8)
    }

    private func sideViewSamples(
        startX: Double,
        startY: Double,
        dxPerFrame: Double,
        dyUpPerFrame: Double,
        frames: Int,
        dt: Double
    ) -> [BallSample] {
        (0..<frames).map { index in
            BallSample(
                timeSeconds: Double(index) * dt,
                xPixels: startX + Double(index) * dxPerFrame,
                yPixels: startY - Double(index) * dyUpPerFrame
            )
        }
    }
}
