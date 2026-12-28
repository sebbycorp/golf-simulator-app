import XCTest
@testable import GolfCore

final class BallLockTests: XCTestCase {
    func testSteadyBlobInsideTheRingBecomesReady() {
        var engine = makeEngine()
        var snapshot = BallLockSnapshot(status: .searching)
        for step in 0..<6 {
            snapshot = engine.ingest(
                BallObservation(
                    timeSeconds: Double(step) * 0.10,
                    blob: DetectedBlob(x: 118, y: 206, radius: 4, brightness: 230)
                )
            )
        }
        XCTAssertEqual(snapshot.status, .ready)
        XCTAssertEqual(snapshot.pillText, "Ball Ready — Swing!")
        XCTAssertEqual(snapshot.launchOriginX ?? 0, 118, accuracy: 0.5)
        XCTAssertEqual(snapshot.launchOriginY ?? 0, 206, accuracy: 0.5)
        XCTAssertEqual(BallLockStatus.ready.pillText, "Ball Ready — Swing!")
        XCTAssertEqual(BallLockStatus.searching.pillText, "Searching for ball")
        XCTAssertEqual(BallLockStatus.launched.pillText, "Tracking the shot")
    }

    func testMissingBlobStaysSearching() {
        var engine = makeEngine()
        let snapshot = engine.ingest(BallObservation(timeSeconds: 0, blob: nil))
        XCTAssertEqual(snapshot.status, .searching)
        XCTAssertEqual(snapshot.pillText, "Searching for ball")
    }

    func testHandPlacementThenSettleBecomesReadyWithoutLaunching() {
        var engine = makeEngine()
        var snapshot = engine.ingest(
            BallObservation(
                timeSeconds: 0.00,
                blob: DetectedBlob(x: 100, y: 200, radius: 10, brightness: 180),
                handInZone: true
            )
        )
        XCTAssertEqual(snapshot.status, .placing)
        XCTAssertNotEqual(snapshot.status, .launched)

        snapshot = engine.ingest(
            BallObservation(
                timeSeconds: 0.12,
                blob: DetectedBlob(x: 108, y: 198, radius: 5, brightness: 220),
                handInZone: true
            )
        )
        XCTAssertNotEqual(snapshot.status, .ready)
        XCTAssertNotEqual(snapshot.status, .launched)

        for step in 0..<6 {
            snapshot = engine.ingest(
                BallObservation(
                    timeSeconds: 0.20 + Double(step) * 0.10,
                    blob: DetectedBlob(x: 112, y: 197, radius: 4, brightness: 230)
                )
            )
        }
        XCTAssertEqual(snapshot.status, .ready)
        XCTAssertFalse(snapshot.newBallReady)
        XCTAssertEqual(snapshot.launchOriginX ?? 0, 112, accuracy: 1.0)
    }

    func testSlowNudgeDoesNotLaunch() {
        var engine = readyEngine(x: 110, y: 200)
        let snapshot = engine.ingest(
            BallObservation(
                timeSeconds: 1.00,
                blob: DetectedBlob(x: 114, y: 200, radius: 4, brightness: 230)
            )
        )
        XCTAssertEqual(snapshot.status, .ready)
    }

    func testFastExitInSwingDirectionLaunchesFromSettledCentroid() {
        var engine = readyEngine(x: 112, y: 198)
        let originX = engine.settledCentroidX ?? 0
        let snapshot = engine.ingest(
            BallObservation(
                timeSeconds: 0.62,
                blob: DetectedBlob(x: 168, y: 186, radius: 4, brightness: 230)
            )
        )
        XCTAssertEqual(snapshot.status, .launched)
        XCTAssertEqual(snapshot.launchOriginX ?? 0, originX, accuracy: 0.01)
        XCTAssertEqual(engine.settledCentroidX ?? 0, originX, accuracy: 0.01)
    }

    func testRightToLeftLaunchRequiresTheConfiguredDirection() {
        var engine = makeEngine(direction: .rightToLeft)
        engine = readyEngine(x: 110, y: 200, direction: .rightToLeft)
        let wrongWay = engine.ingest(
            BallObservation(
                timeSeconds: 0.62,
                blob: DetectedBlob(x: 168, y: 198, radius: 4, brightness: 230)
            )
        )
        XCTAssertNotEqual(wrongWay.status, .launched)

        var leftEngine = readyEngine(x: 110, y: 200, direction: .rightToLeft)
        let launched = leftEngine.ingest(
            BallObservation(
                timeSeconds: 0.62,
                blob: DetectedBlob(x: 52, y: 190, radius: 4, brightness: 230)
            )
        )
        XCTAssertEqual(launched.status, .launched)
    }

    func testOldBallDoesNotRelockUntilTheZoneClears() {
        var engine = makeEngine()
        engine.beginPostShot(previousCentroidX: 110, previousCentroidY: 200)
        var snapshot = BallLockSnapshot(status: .searching)
        for step in 0..<6 {
            snapshot = engine.ingest(
                BallObservation(
                    timeSeconds: Double(step) * 0.10,
                    blob: DetectedBlob(x: 110, y: 200, radius: 4, brightness: 230)
                )
            )
        }
        XCTAssertNotEqual(snapshot.status, .ready)
        XCTAssertFalse(snapshot.newBallReady)
    }

    func testNewBallDuringPostShotHoldSignalsReady() {
        var engine = makeEngine()
        engine.beginPostShot(previousCentroidX: 110, previousCentroidY: 200)
        _ = engine.ingest(BallObservation(timeSeconds: 0.00, blob: nil))
        var snapshot = BallLockSnapshot(status: .searching)
        for step in 0..<6 {
            snapshot = engine.ingest(
                BallObservation(
                    timeSeconds: 0.10 + Double(step) * 0.10,
                    blob: DetectedBlob(x: 124, y: 194, radius: 4, brightness: 230)
                )
            )
        }
        XCTAssertEqual(snapshot.status, .ready)
        XCTAssertTrue(snapshot.newBallReady)
        XCTAssertEqual(snapshot.launchOriginX ?? 0, 124, accuracy: 1.0)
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

    private func makeEngine(direction: HitterDirection = .leftToRight) -> BallLockEngine {
        BallLockEngine(ringX: 110, ringY: 200, ringRadius: 36, hitterDirection: direction)
    }

    private func readyEngine(x: Double, y: Double, direction: HitterDirection = .leftToRight) -> BallLockEngine {
        var engine = makeEngine(direction: direction)
        for step in 0..<6 {
            _ = engine.ingest(
                BallObservation(
                    timeSeconds: Double(step) * 0.10,
                    blob: DetectedBlob(x: x, y: y, radius: 4, brightness: 230)
                )
            )
        }
        return engine
    }
}
