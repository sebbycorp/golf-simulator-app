import { integrateFlight, sampleTrajectory, type TrajectoryPoint, type Vec3 } from './integrate'
import { simulateBounceRoll } from './landing'
import { clamp, degToRad, feetToMeters, metersToFeet, mphToMps } from './units'

export type BaseballJudgment = 'HOME RUN' | 'FOUL' | 'WARNING TRACK' | 'OUT'

export interface BaseballShotInput {
  exitVelocityMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  spinRpm?: number
}

export interface BaseballFlightResult {
  exitVelocityMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  projectedDistanceFt: number
  apexFeet: number
  judgment: BaseballJudgment
  callout: string
  isOut: boolean
  trajectory: TrajectoryPoint[]
  flightTime: number
  landing: TrajectoryPoint
  fenceDistanceFt: number
}

export const FOUL_LINE_DEG = 45
export const WALL_HEIGHT_FT = 8
export const WARNING_TRACK_FT = 18
export const LF_FENCE_FT = 330
export const CF_FENCE_FT = 400
export const RF_FENCE_FT = 330

export function fenceDistanceFt(sprayAngleDeg: number): number {
  const spray = clamp(sprayAngleDeg, -FOUL_LINE_DEG, FOUL_LINE_DEG)
  const t = Math.abs(spray) / FOUL_LINE_DEG
  return CF_FENCE_FT + (LF_FENCE_FT - CF_FENCE_FT) * t
}

export function baseballCallout(judgment: BaseballJudgment, distanceFt: number): string {
  if (judgment === 'HOME RUN' && distanceFt >= 450) return 'MOONSHOT!'
  if (judgment === 'HOME RUN' && distanceFt >= 420) return 'UPPER DECK!'
  if (judgment === 'HOME RUN') return 'GONE!'
  if (judgment === 'WARNING TRACK') return 'WARNING TRACK!'
  if (judgment === 'FOUL') return 'FOUL BALL!'
  return 'OUT!'
}

function heightAtDistance(trajectory: TrajectoryPoint[], distanceMeters: number): number {
  for (let i = 1; i < trajectory.length; i += 1) {
    const prev = trajectory[i - 1]
    const next = trajectory[i]
    const prevD = Math.hypot(prev.x, prev.z)
    const nextD = Math.hypot(next.x, next.z)
    if (prevD <= distanceMeters && nextD >= distanceMeters) {
      const span = Math.max(nextD - prevD, 1e-6)
      const u = (distanceMeters - prevD) / span
      return prev.y + (next.y - prev.y) * u
    }
  }
  return 0
}

export function flyBaseball(input: BaseballShotInput): BaseballFlightResult {
  const speed = mphToMps(clamp(input.exitVelocityMph, 1, 130))
  const launch = degToRad(clamp(input.launchAngleDeg, -10, 70))
  const spray = degToRad(clamp(input.sprayAngleDeg, -90, 90))
  const spinRpm = input.spinRpm ?? 1800 + Math.max(input.launchAngleDeg, 0) * 40
  const startVelocity: Vec3 = {
    x: speed * Math.cos(launch) * Math.cos(spray),
    y: speed * Math.sin(launch),
    z: speed * Math.cos(launch) * Math.sin(spray),
  }

  const flight = integrateFlight(startVelocity, {
    mass: 0.145,
    radius: 0.0366,
    dragCd: 0.385,
    liftCl: 0.21,
    liftSpinScale: 1.35,
    spinRadPerSec: Math.max(spinRpm, 0) * ((2 * Math.PI) / 60),
    dt: 0.003,
  })

  const projectedDistanceFt = metersToFeet(Math.hypot(flight.landing.x, flight.landing.z))
  const apexFeet = metersToFeet(flight.apexMeters)
  const fenceFt = fenceDistanceFt(input.sprayAngleDeg)
  const fenceM = feetToMeters(fenceFt)
  const heightAtFenceFt = metersToFeet(heightAtDistance(flight.trajectory, fenceM))
  const absSpray = Math.abs(input.sprayAngleDeg)

  let judgment: BaseballJudgment
  if (absSpray > FOUL_LINE_DEG) {
    judgment = 'FOUL'
  } else if (projectedDistanceFt >= fenceFt && heightAtFenceFt >= WALL_HEIGHT_FT) {
    judgment = 'HOME RUN'
  } else if (projectedDistanceFt >= fenceFt - WARNING_TRACK_FT) {
    judgment = 'WARNING TRACK'
  } else {
    judgment = 'OUT'
  }

  const landsInField = judgment !== 'HOME RUN'
  const grounded = landsInField
    ? simulateBounceRoll({
        landing: flight.landing,
        landingVelocity: flight.landingVelocity,
        surface: Math.hypot(flight.landing.x, flight.landing.z) < feetToMeters(95) ? 'dirt' : 'grass',
        spinRpm,
      })
    : null
  const trajectory = grounded ? [...flight.trajectory, ...grounded.trajectory.slice(1)] : flight.trajectory
  const flightTime = grounded ? grounded.rest.t : flight.flightTime

  return {
    exitVelocityMph: input.exitVelocityMph,
    launchAngleDeg: input.launchAngleDeg,
    sprayAngleDeg: input.sprayAngleDeg,
    projectedDistanceFt,
    apexFeet,
    judgment,
    callout: baseballCallout(judgment, projectedDistanceFt),
    isOut: judgment === 'OUT' || judgment === 'WARNING TRACK',
    trajectory,
    flightTime,
    landing: flight.landing,
    fenceDistanceFt: fenceFt,
  }
}

export function baseballPointAt(result: BaseballFlightResult, time: number): TrajectoryPoint {
  return sampleTrajectory(result.trajectory, time)
}
