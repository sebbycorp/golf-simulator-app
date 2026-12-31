import XCTest
@testable import GolfCore

final class ShotSessionTests: XCTestCase {
    func testStartsOnShotOne() {
        let session = ShotSession()
        XCTAssertEqual(session.counterBadge, "PLAYER 1 · SHOT 1")
        XCTAssertEqual(session.prompt, "PLACE A BALL DOWN")
    }

    func testLandingAsksForANewBall() {
        var session = ShotSession()
        session.ballBecameReady()
        session.shotFired()
        session.shotLanded()
        XCTAssertEqual(session.phase, .placeNewBall)
        XCTAssertEqual(session.prompt, "PLACE A NEW BALL DOWN")
        XCTAssertEqual(session.shotNumber, 1)
    }

    func testNewBallPlacementAdvancesTheShotAndArmsReady() {
        var session = ShotSession()
        session.ballBecameReady()
        session.shotFired()
        session.shotLanded()
        session.newBallPlaced()
        XCTAssertEqual(session.shotNumber, 2)
        XCTAssertEqual(session.phase, .ready)
        XCTAssertEqual(session.counterBadge, "PLAYER 1 · SHOT 2")
        XCTAssertEqual(session.prompt, "SHOT 2 — BALL READY, SWING!")
    }

    func testTimeoutAdvanceWaitsForTheNextBall() {
        var session = ShotSession()
        session.ballBecameReady()
        session.shotFired()
        session.shotLanded()
        session.prepareNextShotSlot()
        XCTAssertEqual(session.shotNumber, 2)
        XCTAssertEqual(session.phase, .waitingForBall)
        XCTAssertEqual(session.prompt, "PLACE A NEW BALL DOWN")
    }
}
