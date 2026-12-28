import XCTest
@testable import GolfCore

final class ClosestToPinTests: XCTestCase {
    func testRoundStartsAtOneHundredFiftyYards() {
        let round = ClosestToPinRound()
        XCTAssertEqual(round.currentTargetYards, 150)
        XCTAssertEqual(round.remainingShots, 10)
        XCTAssertFalse(round.isComplete)
    }

    func testDistanceToPinOnTheNumberIsLateralMiss() {
        let distance = ClosestToPinRound.distanceToPin(carryYards: 150, lateralYards: 6, targetYards: 150)
        XCTAssertEqual(distance, 6, accuracy: 0.001)
    }

    func testTightShotScoresTenAndStartsAStreak() {
        var round = ClosestToPinRound()
        let shot = round.record(carryYards: 151, lateralYards: 1)
        XCTAssertEqual(shot?.points, 10)
        XCTAssertEqual(round.streak, 1)
        XCTAssertEqual(round.bestStreak, 1)
        XCTAssertEqual(round.currentTargetYards, 100)
    }

    func testMissResetsTheStreakButKeepsBest() {
        var round = ClosestToPinRound()
        round.record(carryYards: 150, lateralYards: 0)
        round.record(carryYards: 100, lateralYards: 2)
        round.record(carryYards: 40, lateralYards: 30)
        XCTAssertEqual(round.streak, 0)
        XCTAssertEqual(round.bestStreak, 2)
        XCTAssertEqual(round.totalPoints, 10 + 10 + 1)
    }

    func testTenShotsCompleteTheRound() {
        var round = ClosestToPinRound()
        for _ in 0..<10 {
            round.record(carryYards: round.currentTargetYards, lateralYards: 0)
        }
        XCTAssertTrue(round.isComplete)
        XCTAssertEqual(round.shots.count, 10)
        XCTAssertNil(round.record(carryYards: 150, lateralYards: 0))
        XCTAssertEqual(round.totalPoints, 100)
    }

    func testPointsFallOffWithDistance() {
        XCTAssertEqual(ClosestToPinRound.points(forDistance: 2), 10)
        XCTAssertEqual(ClosestToPinRound.points(forDistance: 6), 7)
        XCTAssertEqual(ClosestToPinRound.points(forDistance: 12), 5)
        XCTAssertEqual(ClosestToPinRound.points(forDistance: 20), 3)
        XCTAssertEqual(ClosestToPinRound.points(forDistance: 40), 1)
    }
}
