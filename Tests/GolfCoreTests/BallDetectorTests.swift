import XCTest
@testable import GolfCore

final class BallDetectorTests: XCTestCase {
    func testFindsABrightMovingBlobNearTheSeed() {
        var previous = blank(width: 80, height: 80, fill: 40)
        paintBlob(&previous, x: 30, y: 40, radius: 3, value: 230)
        var current = blank(width: 80, height: 80, fill: 40)
        paintBlob(&current, x: 38, y: 36, radius: 3, value: 240)

        let blob = BallDetector.detect(
            current: current,
            previous: previous,
            seedX: 32,
            seedY: 40,
            searchRadius: 24
        )
        XCTAssertNotNil(blob)
        XCTAssertEqual(blob?.x ?? 0, 38, accuracy: 2.5)
        XCTAssertEqual(blob?.y ?? 0, 36, accuracy: 2.5)
    }

    func testIgnoresAStaticWindowWhenTheBallMoves() {
        var previous = blank(width: 90, height: 90, fill: 30)
        paintRect(&previous, x: 4, y: 4, w: 22, h: 18, value: 250)
        paintBlob(&previous, x: 50, y: 50, radius: 3, value: 235)
        var current = blank(width: 90, height: 90, fill: 30)
        paintRect(&current, x: 4, y: 4, w: 22, h: 18, value: 250)
        paintBlob(&current, x: 58, y: 46, radius: 3, value: 235)

        let blob = BallDetector.detect(
            current: current,
            previous: previous,
            seedX: 50,
            seedY: 50,
            searchRadius: 20
        )
        XCTAssertNotNil(blob)
        XCTAssertGreaterThan(blob?.x ?? 0, 40)
        XCTAssertEqual(blob?.x ?? 0, 58, accuracy: 3)
    }

    func testEmptyFrameReturnsNothing() {
        let frame = blank(width: 40, height: 40, fill: 20)
        let blob = BallDetector.detect(current: frame, previous: nil, seedX: 20, seedY: 20, searchRadius: 12)
        XCTAssertNil(blob)
    }

    private func blank(width: Int, height: Int, fill: UInt8) -> GrayFrame {
        GrayFrame(width: width, height: height, pixels: Array(repeating: fill, count: width * height))
    }

    private func paintBlob(_ frame: inout GrayFrame, x: Int, y: Int, radius: Int, value: UInt8) {
        for py in (y - radius)...(y + radius) {
            for px in (x - radius)...(x + radius) {
                guard px >= 0, py >= 0, px < frame.width, py < frame.height else { continue }
                if hypot(Double(px - x), Double(py - y)) <= Double(radius) {
                    frame.pixels[py * frame.width + px] = value
                }
            }
        }
    }

    private func paintRect(_ frame: inout GrayFrame, x: Int, y: Int, w: Int, h: Int, value: UInt8) {
        for py in y..<(y + h) {
            for px in x..<(x + w) {
                guard px >= 0, py >= 0, px < frame.width, py < frame.height else { continue }
                frame.pixels[py * frame.width + px] = value
            }
        }
    }
}
