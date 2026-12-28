import XCTest
@testable import GolfCore

final class BallLockTests: XCTestCase {
    func testSteadyBlobInsideTheRingBecomesReady() {
        let blob = DetectedBlob(x: 100, y: 200, radius: 4, brightness: 230)
        let points = Array(repeating: (x: 100.0, y: 200.0), count: 5)
        let snapshot = BallLock.nextStatus(
            current: .searching,
            blob: blob,
            ringX: 102,
            ringY: 198,
            ringRadius: 28,
            recentPoints: points
        )
        XCTAssertEqual(snapshot.status, .ready)
        XCTAssertEqual(snapshot.pillText, "Ball Ready — Swing!")
        XCTAssertEqual(BallLockStatus.ready.pillText, "Ball Ready — Swing!")
        XCTAssertEqual(BallLockStatus.searching.pillText, "Searching for ball")
        XCTAssertEqual(BallLockStatus.launched.pillText, "Tracking the shot")
    }

    func testMissingBlobStaysSearching() {
        let snapshot = BallLock.nextStatus(
            current: .searching,
            blob: nil,
            ringX: 100,
            ringY: 200,
            ringRadius: 28,
            recentPoints: []
        )
        XCTAssertEqual(snapshot.status, .searching)
        XCTAssertEqual(snapshot.pillText, "Searching for ball")
    }

    func testReadyBallLeavingTheRingLaunches() {
        let blob = DetectedBlob(x: 160, y: 180, radius: 4, brightness: 230)
        let snapshot = BallLock.nextStatus(
            current: .ready,
            blob: blob,
            ringX: 100,
            ringY: 200,
            ringRadius: 28,
            recentPoints: [(160, 180)]
        )
        XCTAssertEqual(snapshot.status, .launched)
        XCTAssertTrue(BallLock.hasLeftRing(x: 160, y: 180, ringX: 100, ringY: 200, ringRadius: 28))
    }

    func testJitteryBlobIsNotSteady() {
        XCTAssertFalse(BallLock.isSteady([(100, 200), (118, 214), (90, 188)]))
        XCTAssertTrue(BallLock.isSteady([(100, 200), (102, 201), (99, 198)]))
    }

    func testLockFindsAStillBrightBall() {
        var frame = GrayFrame(width: 60, height: 60, pixels: Array(repeating: 30, count: 3600))
        for y in 28...32 {
            for x in 28...32 {
                frame.pixels[y * 60 + x] = 235
            }
        }
        let blob = BallDetector.lock(current: frame, seedX: 30, seedY: 30, searchRadius: 16)
        XCTAssertNotNil(blob)
        XCTAssertEqual(blob?.x ?? 0, 30, accuracy: 2)
        XCTAssertEqual(blob?.y ?? 0, 30, accuracy: 2)
    }
}
