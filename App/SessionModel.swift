import Foundation
import GolfCore
import SwiftUI

enum AppScreen {
    case setup
    case record
    case review
    case result
    case log
}

@MainActor
final class SessionModel: ObservableObject {
    @Published var screen: AppScreen = .setup
    @Published var cameraDistanceFeet = 10.0
    @Published var draft: ReviewDraft?
    @Published var clipURL: URL?
    @Published var result: FlightResult?
    @Published var confirmedInput: ShotInput?
    @Published var saveError: String?
    @Published var analysisMessage = ""
    @Published var shots: [ShotRecord] = []
    @Published var openedShot: ShotRecord?

    let camera = CameraRecorder()

    private var log: ShotLog {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return ShotLog(directory: documents.appendingPathComponent("Shots", isDirectory: true))
    }

    func openCamera() async {
        await camera.prepare()
        screen = .record
    }

    func finishRecording() async {
        do {
            let url = try await camera.stopRecording()
            clipURL = url
            screen = .review
            analysisMessage = "Reading the ball flight."
            let tracked = await BallTracker.samples(in: url)
            let estimate = ShotReader.estimate(
                samples: tracked.samples,
                cameraDistanceFeet: cameraDistanceFeet,
                frameWidthPixels: tracked.frameWidth
            )
            draft = ReviewDraft(estimate: estimate, cameraDistanceFeet: cameraDistanceFeet, clipFileName: url.lastPathComponent)
            analysisMessage = ""
        } catch {
            analysisMessage = "The recording could not be saved. Record the swing again."
            screen = .record
        }
    }

    func confirmShot() {
        guard var draft, draft.canConfirm, let clipURL else { return }
        let input = draft.confirmedInput()
        let flight = FlightModel.fly(input)
        let record = ShotRecord(
            id: UUID(),
            createdAt: Date(),
            cameraDistanceFeet: draft.cameraDistanceFeet,
            ballSpeedMph: input.ballSpeedMph,
            startDirectionDegrees: input.startDirectionDegrees,
            launchAngleDegrees: input.launchAngleDegrees,
            carryYards: flight.carryYards,
            lateralYards: flight.lateralYards,
            surface: flight.surface,
            clipFileName: "\(UUID().uuidString).mov"
        )
        do {
            try log.save(record, clipURL: clipURL)
            saveError = nil
            confirmedInput = input
            result = flight
            openedShot = record
            screen = .result
            refreshLog()
        } catch {
            saveError = "The shot could not be saved. It is still on this screen."
        }
        self.draft = draft
    }

    func discardReview() {
        draft = nil
        clipURL = nil
        saveError = nil
        result = nil
        screen = .record
    }

    func refreshLog() {
        shots = (try? log.all()) ?? []
    }

    func open(_ shot: ShotRecord) {
        openedShot = shot
        clipURL = log.clipURL(for: shot)
        confirmedInput = ShotInput(
            ballSpeedMph: shot.ballSpeedMph,
            startDirectionDegrees: shot.startDirectionDegrees,
            launchAngleDegrees: shot.launchAngleDegrees
        )
        result = FlightModel.fly(confirmedInput!)
        screen = .result
    }

    func clipURL(for shot: ShotRecord) -> URL {
        log.clipURL(for: shot)
    }
}
