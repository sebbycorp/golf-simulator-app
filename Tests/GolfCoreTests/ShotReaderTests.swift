import XCTest
@testable import GolfCore

final class ShotReaderTests: XCTestCase {
    func testKnownPathProducesSpeedAndDirection() {
        let samples = [
            BallSample(timeSeconds: 0.00, xPixels: 700, yPixels: 800),
            BallSample(timeSeconds: 0.01, xPixels: 1020, yPixels: 760),
            BallSample(timeSeconds: 0.02, xPixels: 1340, yPixels: 720)
        ]
        let estimate = ShotReader.estimate(samples: samples, cameraDistanceFeet: 10, frameWidthPixels: 1920)
        guard case let .measured(speed, direction) = estimate else {
            return XCTFail("Expected a measured shot")
        }
        XCTAssertGreaterThan(speed, 30)
        XCTAssertLessThan(speed, 200)
        XCTAssertGreaterThan(direction, 0)
    }

    func testEmptySamplesFail() {
        let estimate = ShotReader.estimate(samples: [], cameraDistanceFeet: 10, frameWidthPixels: 1920)
        XCTAssertEqual(estimate, .failed)
    }

    func testSingleSampleFails() {
        let estimate = ShotReader.estimate(
            samples: [BallSample(timeSeconds: 0, xPixels: 100, yPixels: 100)],
            cameraDistanceFeet: 10,
            frameWidthPixels: 1920
        )
        XCTAssertEqual(estimate, .failed)
    }
}
