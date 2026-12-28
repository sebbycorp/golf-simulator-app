import XCTest
@testable import GolfCore

final class DispersionTests: XCTestCase {
    func testClubAveragesIgnoreOtherClubs() {
        let driver = shot(club: .driver, carry: 240, total: 265, speed: 155, lateral: 4)
        let iron = shot(club: .iron7, carry: 150, total: 158, speed: 112, lateral: -3)
        let stats = Dispersion.stats(for: .driver, shots: [driver, iron])
        XCTAssertEqual(stats.shotCount, 1)
        XCTAssertEqual(stats.averageCarryYards, 240, accuracy: 0.01)
        XCTAssertEqual(stats.averageTotalYards, 265, accuracy: 0.01)
        XCTAssertEqual(stats.averageBallSpeedMph, 155, accuracy: 0.01)
        XCTAssertEqual(stats.points.count, 1)
        XCTAssertEqual(stats.points[0].lateralYards, 4, accuracy: 0.01)
    }

    func testEmptyClubHasZeroAverages() {
        let stats = Dispersion.stats(for: .sandWedge, shots: [])
        XCTAssertEqual(stats.shotCount, 0)
        XCTAssertEqual(stats.averageCarryYards, 0)
        XCTAssertTrue(stats.points.isEmpty)
    }

    func testTwoShotsAverageCarry() {
        let a = shot(club: .iron7, carry: 140, total: 148, speed: 108, lateral: 2)
        let b = shot(club: .iron7, carry: 160, total: 168, speed: 116, lateral: -2)
        let stats = Dispersion.stats(for: .iron7, shots: [a, b])
        XCTAssertEqual(stats.averageCarryYards, 150, accuracy: 0.01)
        XCTAssertEqual(stats.averageBallSpeedMph, 112, accuracy: 0.01)
    }

    private func shot(club: Club, carry: Double, total: Double, speed: Double, lateral: Double) -> ShotRecord {
        ShotRecord(
            id: UUID(),
            createdAt: Date(),
            cameraDistanceFeet: 10,
            ballSpeedMph: speed,
            startDirectionDegrees: 0,
            launchAngleDegrees: club.defaultLaunchAngleDegrees,
            carryYards: carry,
            lateralYards: lateral,
            surface: .fairway,
            clipFileName: "clip.mov",
            club: club,
            totalYards: total
        )
    }
}
