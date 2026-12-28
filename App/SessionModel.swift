import Foundation
import GolfCore
import SwiftUI
import UIKit

enum AppScreen {
    case ready
    case reading
    case result
    case adjust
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
    @Published var screen: AppScreen = .ready
    @Published var cameraDistanceFeet = 7.0
    @Published var hitterDirection: HitterDirection = .leftToRight
    @Published var selectedClub: Club = .driver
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
    @Published var reticle = CGPoint(x: 0.50, y: 0.62)
    @Published var playMode: PlayMode = .range
    @Published var closestRound = ClosestToPinRound()
    @Published var lastCallout = ""
    @Published var showTopDown = false
    @Published var personalBestCarry: Double = 0
    @Published var usedEstimate = false
    @Published var autoReadyEnabled = true
    @Published var holdResult = false
    @Published var autoReadyProgress = 0.0
    @Published var demoShotIndex = 0
    @Published var flightNonce = 0
    @Published var shotSession = ShotSession()
    @Published var ballColorMode: BallColorMode = .yellow
    @Published var calibrationMessage = ""

    let camera = CameraRecorder()
    let autoReadySeconds = 5.0

    private var autoReadyTask: Task<Void, Never>?

    var isSimulator: Bool {
        #if targetEnvironment(simulator)
        true
        #else
        false
        #endif
    }

    private var log: ShotLog {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return ShotLog(directory: documents.appendingPathComponent("Shots", isDirectory: true))
    }

    func startSession() async {
        UIApplication.shared.isIdleTimerDisabled = true
        Feedback.prepare()
        camera.reticle = reticle
        camera.hitterDirection = hitterDirection
        camera.colorMode = ballColorMode
        camera.onShot = { [weak self] capture in
            Task { @MainActor in
                await self?.ingestLiveShot(capture)
            }
        }
        camera.onNewBallReady = { [weak self] in
            Task { @MainActor in
                self?.handleNewBallReady()
            }
        }
        await camera.prepare()
        camera.armHandsFree()
        screen = .ready
    }

    func stopSession() {
        autoReadyTask?.cancel()
        camera.disarmHandsFree()
        UIApplication.shared.isIdleTimerDisabled = false
    }

    func playDemoShot() {
        usedEstimate = false
        let input = DemoShot.input(club: selectedClub, shotIndex: demoShotIndex)
        demoShotIndex += 1
        shotSession.shotFired()
        fly(input: input, clipURL: nil, samples: [], estimated: false)
    }

    func tapToHit() {
        if isSimulator {
            playDemoShot()
            return
        }
        camera.forceCapture()
    }

    func ingestLiveShot(_ capture: LiveShotCapture) async {
        screen = .reading
        analysisMessage = "Reading ball speed and launch."
        Feedback.capture()
        trackedSamples = capture.samples
        trackedFrameWidth = capture.frameWidth
        trackedFrameHeight = capture.frameHeight
        clipURL = capture.clipURL

        var estimate = ShotReader.estimateSideView(
            samples: capture.samples,
            cameraDistanceFeet: cameraDistanceFeet,
            frameWidthPixels: capture.frameWidth,
            frameHeightPixels: capture.frameHeight,
            hitterDirection: hitterDirection,
            isPortrait: capture.isPortrait
        )

        if estimate == .failed, let clip = capture.clipURL {
            let tracked = await BallTracker.samples(
                in: clip,
                reticle: reticle,
                hitterDirection: hitterDirection
            )
            trackedSamples = tracked.samples
            trackedFrameWidth = tracked.frameWidth
            trackedFrameHeight = tracked.frameHeight
            estimate = ShotReader.estimateSideView(
                samples: tracked.samples,
                cameraDistanceFeet: cameraDistanceFeet,
                frameWidthPixels: tracked.frameWidth,
                frameHeightPixels: tracked.frameHeight,
                hitterDirection: hitterDirection,
                isPortrait: tracked.isPortrait
            )
        }

        let resolved = ShotReader.resolve(
            estimate: estimate,
            club: selectedClub,
            samples: trackedSamples
        )
        usedEstimate = resolved.isEstimated
        let input = ShotInput(
            ballSpeedMph: resolved.ballSpeedMph ?? selectedClub.typicalBallSpeedMph,
            startDirectionDegrees: resolved.startDirectionDegrees ?? 0,
            launchAngleDegrees: resolved.launchAngleDegrees ?? selectedClub.defaultLaunchAngleDegrees,
            spinRpm: selectedClub.defaultSpinRpm,
            club: selectedClub
        )
        analysisMessage = ""
        shotSession.shotFired()
        fly(input: input, clipURL: capture.clipURL, samples: trackedSamples, estimated: usedEstimate)
    }

    func fly(input: ShotInput, clipURL: URL?, samples: [BallSample], estimated: Bool) {
        autoReadyTask?.cancel()
        holdResult = false
        autoReadyProgress = 0
        let flight = FlightModel.fly(input)
        let record = ShotRecord(
            id: UUID(),
            createdAt: Date(),
            cameraDistanceFeet: cameraDistanceFeet,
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
            samples: samples
        )
        do {
            try log.save(record, clipURL: clipURL)
            saveError = nil
        } catch {
            saveError = "The shot flew, but it could not be saved."
        }

        confirmedInput = input
        result = flight
        openedShot = record
        trackedSamples = samples
        usedEstimate = estimated
        self.clipURL = clipURL
        flightNonce += 1
        draft = ReviewDraft(
            estimate: estimated
                ? .estimated(
                    ballSpeedMph: input.ballSpeedMph,
                    startDirectionDegrees: input.startDirectionDegrees,
                    launchAngleDegrees: input.launchAngleDegrees
                )
                : .measured(
                    ballSpeedMph: input.ballSpeedMph,
                    startDirectionDegrees: input.startDirectionDegrees,
                    launchAngleDegrees: input.launchAngleDegrees
                ),
            cameraDistanceFeet: cameraDistanceFeet,
            club: input.club,
            samples: samples
        )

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
    }

    func flightLanded() {
        shotSession.shotLanded()
        camera.watchForNewBall()
        guard screen == .result, autoReadyEnabled, !holdResult else { return }
        startAutoReadyCountdown()
    }

    func markBallReady() {
        guard shotSession.phase != .ready else { return }
        shotSession.ballBecameReady()
        Feedback.ballReady()
    }

    func handleNewBallReady() {
        autoReadyTask?.cancel()
        autoReadyProgress = 0
        holdResult = false
        shotSession.newBallPlaced()
        Feedback.ballReady()
        result = nil
        draft = nil
        clipURL = nil
        trackedSamples = []
        usedEstimate = false
        showTopDown = false
        if playMode == .closestToPin, closestRound.isComplete {
            screen = .closestToPin
            return
        }
        screen = .ready
        camera.resumeArmedAfterNewBall()
    }

    func setBallColorMode(_ mode: BallColorMode) {
        ballColorMode = mode
        camera.colorMode = mode
        if mode == .calibrate {
            calibrateBall()
        }
    }

    func calibrateBall() {
        if camera.calibrateBall() {
            ballColorMode = .calibrate
            calibrationMessage = "Ball calibrated."
        } else {
            calibrationMessage = "Place the ball in the ring, then tap Calibrate."
        }
    }

    func holdOnResult() {
        holdResult = true
        autoReadyTask?.cancel()
        autoReadyProgress = 0
    }

    func replayFlight() {
        holdOnResult()
        flightNonce += 1
    }

    func applyAdjustedNumbers() {
        guard let draft, draft.canConfirm else { return }
        fly(
            input: draft.confirmedInput(),
            clipURL: clipURL,
            samples: draft.samples,
            estimated: false
        )
    }

    func nextShot() {
        autoReadyTask?.cancel()
        autoReadyProgress = 0
        holdResult = false
        result = nil
        draft = nil
        clipURL = nil
        trackedSamples = []
        usedEstimate = false
        showTopDown = false
        if playMode == .closestToPin, closestRound.isComplete {
            screen = .closestToPin
            return
        }
        screen = .ready
        camera.reticle = reticle
        camera.hitterDirection = hitterDirection
        camera.colorMode = ballColorMode
        camera.armHandsFree()
        if shotSession.phase == .placeNewBall || shotSession.phase == .inFlight {
            shotSession.prepareNextShotSlot()
        }
    }

    func refreshLog() {
        shots = (try? log.all()) ?? []
        personalBestCarry = shots.map(\.carryYards).max() ?? personalBestCarry
    }

    func open(_ shot: ShotRecord) {
        autoReadyTask?.cancel()
        holdResult = true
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
        flightNonce += 1
        screen = .result
    }

    func clipURL(for shot: ShotRecord) -> URL {
        log.clipURL(for: shot)
    }

    func startClosestToPin() {
        playMode = .closestToPin
        closestRound = ClosestToPinRound()
        selectedClub = .iron7
        screen = .ready
        camera.armHandsFree()
    }

    func startRange() {
        playMode = .range
        screen = .ready
        camera.armHandsFree()
    }

    private func startAutoReadyCountdown() {
        autoReadyTask?.cancel()
        autoReadyProgress = 0
        autoReadyTask = Task { @MainActor in
            let steps = 50
            for step in 1...steps {
                try? await Task.sleep(nanoseconds: UInt64(autoReadySeconds / Double(steps) * 1_000_000_000))
                if Task.isCancelled || holdResult { return }
                autoReadyProgress = Double(step) / Double(steps)
            }
            if !Task.isCancelled, !holdResult {
                nextShot()
            }
        }
    }
}
