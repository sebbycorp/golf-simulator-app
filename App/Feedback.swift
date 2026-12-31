import AVFoundation
import AudioToolbox
import UIKit

enum Feedback {
    private static var player: AVAudioPlayer?

    static func prepare() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    static func ballReady() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        playTone(frequency: 740, duration: 0.10)
    }

    static func capture() {
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        playTone(frequency: 880, duration: 0.08)
    }

    static func impact() {
        UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        playTone(frequency: 220, duration: 0.06)
    }

    static func landing(surface: String) {
        UINotificationFeedbackGenerator().notificationOccurred(surface == "green" ? .success : .warning)
        playTone(frequency: surface == "green" ? 660 : 330, duration: 0.12)
    }

    static func personalBest() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        playTone(frequency: 990, duration: 0.16)
    }

    private static func playTone(frequency: Double, duration: Double) {
        let sampleRate = 22050.0
        let count = Int(sampleRate * duration)
        var samples = [Int16](repeating: 0, count: count)
        for i in 0..<count {
            let envelope = 1.0 - Double(i) / Double(count)
            let value = sin(2 * Double.pi * frequency * Double(i) / sampleRate) * envelope * 0.28
            samples[i] = Int16(value * Double(Int16.max))
        }
        var data = Data()
        let headerSize = 44
        let dataSize = samples.count * 2
        func append(_ value: UInt32) {
            var little = value.littleEndian
            data.append(Data(bytes: &little, count: 4))
        }
        func append16(_ value: UInt16) {
            var little = value.littleEndian
            data.append(Data(bytes: &little, count: 2))
        }
        data.append(contentsOf: Array("RIFF".utf8))
        append(UInt32(36 + dataSize))
        data.append(contentsOf: Array("WAVE".utf8))
        data.append(contentsOf: Array("fmt ".utf8))
        append(16)
        append16(1)
        append16(1)
        append(UInt32(sampleRate))
        append(UInt32(sampleRate * 2))
        append16(2)
        append16(16)
        data.append(contentsOf: Array("data".utf8))
        append(UInt32(dataSize))
        samples.withUnsafeBytes { data.append(contentsOf: $0) }
        player = try? AVAudioPlayer(data: data)
        player?.volume = 0.35
        player?.play()
        _ = headerSize
    }
}
