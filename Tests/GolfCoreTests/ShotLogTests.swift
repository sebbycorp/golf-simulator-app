import XCTest
@testable import GolfCore

final class ShotLogTests: XCTestCase {
    func testSavedShotReloadsWithTheSameNumbers() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }

        let clip = directory.appendingPathComponent("source.mov")
        try Data("clip".utf8).write(to: clip)

        let record = ShotRecord(
            id: UUID(),
            createdAt: Date(timeIntervalSince1970: 1_700_000_000),
            cameraDistanceFeet: 10,
            ballSpeedMph: 141,
            startDirectionDegrees: 3,
            launchAngleDegrees: 18,
            carryYards: 212,
            lateralYards: 8,
            surface: .fairway,
            clipFileName: "source.mov"
        )

        let log = ShotLog(directory: directory)
        try log.save(record, clipURL: clip)
        let loaded = try log.load(id: record.id)
        XCTAssertEqual(loaded.ballSpeedMph, 141)
        XCTAssertEqual(loaded.startDirectionDegrees, 3)
        XCTAssertEqual(loaded.launchAngleDegrees, 18)
        XCTAssertEqual(loaded.carryYards, 212)
        XCTAssertEqual(loaded.surface, .fairway)
        XCTAssertEqual(loaded.club, .iron7)
        XCTAssertTrue(FileManager.default.fileExists(atPath: log.clipURL(for: loaded).path))
    }

    func testLegacyRecordWithoutClubStillLoads() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }

        let id = UUID()
        let json = """
        {"id":"\(id.uuidString)","createdAt":0,"cameraDistanceFeet":10,"ballSpeedMph":141,"startDirectionDegrees":3,"launchAngleDegrees":18,"carryYards":212,"lateralYards":8,"surface":"fairway","clipFileName":"legacy.mov"}
        """
        try Data(json.utf8).write(to: directory.appendingPathComponent("\(id.uuidString).json"))
        let loaded = try ShotLog(directory: directory).load(id: id)
        XCTAssertEqual(loaded.club, .iron7)
        XCTAssertEqual(loaded.totalYards, 212)
        XCTAssertTrue(loaded.samples.isEmpty)
    }

    func testEmptyLogHasNoShots() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let log = ShotLog(directory: directory)
        XCTAssertEqual(try log.all().count, 0)
    }
}
