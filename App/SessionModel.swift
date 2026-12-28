import Foundation
import GolfCore
import SwiftUI

enum AppScreen {
    case setup
    case record
    case review
    case result
    case log
    case stats
    case closestToPin
}

enum PlayMode {
    case range
    case closestToPin
}

@MainActor
final class SessionModel: ObservableObject {
    @Published var screen: AppScreen = .setup
    @Published var cameraDistanceFeet = 10.0
    @Published var selectedClub: Club = .iron7
    @Published var draft: ReviewDraft?
    @Published var clipURL: URL?
    @Published var result: FlightResult?
    @Published var confirmedInput: ShotInput?
    @Published var saveError: String?
    @Published var analysisMessage = ""
    @Published var shots: [ShotRecord] = []
    @Published var openedShot: ShotRecord?
    @Published var trackedSamples: [BallSample] = []
    @Published var trackedFrameWidth: Double = 0
    @Published var trackedFrameHeight: Double = 0
    @Published var reticle = CGPoint(x: 0.5, y: 0.72)
    @Published var handsFreeEnabled = false
    @Published var playMode: PlayMode = .range
    @Published var closestRound = ClosestToPinRound()
    @Published var lastCallout = ""
    @Published var showTopDown = false
    @Published var personalBestCarry: Double = 0

    let camera = CameraRecorder()

    private var log: ShotLog {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return ShotLog(directory: documents.appendingPathComponent("Shots", isDirectory: true))
    }

    func openCamera() async {
        Feedback.prepare()
        await camera.prepare()
        camera.handsFreeEnabled = handsFreeEnabled
        camera.reticle = reticle
        screen = playMode == .closestToPin ? .record : .record
        if handsFreeEnabled {
            camera.armHandsFree { [weak self] url in
                Task { @MainActor in
                    await self?.ingestClip(url)
                }
            }
        }
    }

    func finishRecording() async {
        do {
            let url = try await camera.stopRecording()
            await ingestClip(url)
        } catch {
            analysisMessage = "The recording could not be saved. Record the swing again."
            screen = .record
        }
    }

    func ingestClip(_ url: URL) async {
        clipURL = url
        screen = .review
        analysisMessage = "Reading the ball flight."
        Feedback.capture()
        let tracked = await BallTracker.samples(in: url, reticle: reticle)
        trackedSamples = tracked.samples
        trackedFrameWidth = tracked.frameWidth
        trackedFrameHeight = tracked.frameHeight
        let estimate = ShotReader.estimate(
            samples: tracked.samples,
            cameraDistanceFeet: cameraDistanceFeet,
            frameWidthPixels: tracked.frameWidth
        )
        draft = ReviewDraft(
            estimate: estimate,
            cameraDistanceFeet: cameraDistanceFeet,
            clipFileName: url.lastPathComponent,
            club: selectedClub,
            samples: tracked.samples
        )
        analysisMessage = ""
    }

    func confirmShot() {
        guard var draft, draft.canConfirm, let clipURL else { return }
        draft.club = selectedClub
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
            clipFileName: "\(UUID().uuidString).mov",
            club: input.club,
            spinRpm: input.spinRpm,
            apexYards: flight.apexYards,
            totalYards: flight.totalYards,
            rollYards: flight.rollYards,
            samples: draft.samples
        )
        do {
            try log.save(record, clipURL: clipURL)
            saveError = nil
            confirmedInput = input
            result = flight
            openedShot = record
            trackedSamples = draft.samples
            let pinDistance: Double?
            if playMode == .closestToPin {
                let shot = closestRound.record(carryYards: flight.carryYards, lateralYards: flight.lateralYards)
                pinDistance = shot?.distanceToPinYards
            } else {
                pinDistance = ClosestToPinRound.distanceToPin(
                    carryYards: flight.carryYards,
                    lateralYards: flight.lateralYards,
                    targetYards: 152
                )
            }
            lastCallout = ShotCallout.banner(result: flight, pinDistanceYards: pinDistance)
            if flight.carryYards > personalBestCarry {
                personalBestCarry = flight.carryYards
                Feedback.personalBest()
            } else {
                Feedback.landing(surface: flight.surface.rawValue)
            }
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
        trackedSamples = []
        screen = .record
        if handsFreeEnabled {
            camera.armHandsFree { [weak self] url in
                Task { @MainActor in
                    await self?.ingestClip(url)
                }
            }
        }
    }

    func refreshLog() {
        shots = (try? log.all()) ?? []
        personalBestCarry = shots.map(\.carryYards).max() ?? personalBestCarry
    }

    func open(_ shot: ShotRecord) {
        openedShot = shot
        clipURL = log.clipURL(for: shot)
        confirmedInput = ShotInput(
            ballSpeedMph: shot.ballSpeedMph,
            startDirectionDegrees: shot.startDirectionDegrees,
            launchAngleDegrees: shot.launchAngleDegrees,
            spinRpm: shot.spinRpm,
            club: shot.club
        )
        result = FlightModel.fly(confirmedInput!)
        trackedSamples = shot.samples
        lastCallout = ShotCallout.banner(result: result!)
        playMode = .range
        screen = .result
    }

    func clipURL(for shot: ShotRecord) -> URL {
        log.clipURL(for: shot)
    }

    func startClosestToPin() {
        playMode = .closestToPin
        closestRound = ClosestToPinRound()
        selectedClub = .iron7
        screen = .setup
    }

    func startRange() {
        playMode = .range
        screen = .setup
    }
}
