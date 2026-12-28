import XCTest
@testable import GolfCore

final class ImpactDetectorTests: XCTestCase {
    func testQuietRoomDoesNotTrigger() {
        XCTAssertFalse(ImpactDetector.isImpactSpike(recentRms: [0.01, 0.012, 0.011], newRms: 0.02))
    }

    func testClubStrikeSpikeTriggers() {
        XCTAssertTrue(ImpactDetector.isImpactSpike(recentRms: [0.02, 0.018, 0.021, 0.019], newRms: 0.22))
    }

    func testRmsOfSilenceIsZero() {
        XCTAssertEqual(ImpactDetector.rms([0, 0, 0]), 0, accuracy: 0.0001)
    }

    func testRmsOfConstantTone() {
        XCTAssertEqual(ImpactDetector.rms([0.5, -0.5, 0.5, -0.5]), 0.5, accuracy: 0.0001)
    }
}
