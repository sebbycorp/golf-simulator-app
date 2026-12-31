import { CALM_AIR, type Atmosphere } from './atmosphere'
import { integrateFlight, type TrajectoryPoint, type Vec3 } from './integrate'
import { simulateBounceRoll } from './landing'
import { estimateGolfSpin } from './spin'
import {
  clamp,
  degToRad,
  metersToFeet,
  metersToYards,
  mphToMps,
} from './units'

export type GolfClub = 'Driver' | '3W' | '5I' | '7I' | 'PW'

export type GolfSurface = 'fairway' | 'rough' | 'bunker' | 'green' | 'tee'

export interface GolfShotInput {
  ballSpeedMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  club: GolfClub
  spinRpm?: number
  sidespinRpm?: number
  atmosphere?: Atmosphere
}

export interface GolfFlightResult {
  carryYards: number
  totalYards: number
  offlineYards: number
  totalOfflineYards: number
  apexFeet: number
  ballSpeedMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  spinRpm: number
  sidespinRpm: number
  surface: GolfSurface
  callout: string
  trajectory: TrajectoryPoint[]
  flightTime: number
  landing: TrajectoryPoint
}

export const GOLF_CLUBS: GolfClub[] = ['Driver', '3W', '5I', '7I', 'PW']

export const CLUB_SPIN_RPM: Record<GolfClub, number> = {
  Driver: 2550,
  '3W': 3400,
  '5I': 5200,
  '7I': 7000,
  PW: 9200,
}

export const PIN_YARDS = 165
export const GREEN_RADIUS_YARDS = 14

export function golfSurface(carryYards: number, offlineYards: number): GolfSurface {
  const distToPin = Math.hypot(carryYards - PIN_YARDS, offlineYards)
  if (distToPin <= GREEN_RADIUS_YARDS) return 'green'
  if (carryYards >= 148 && carryYards <= 162 && offlineYards >= 12 && offlineYards <= 24) {
    return 'bunker'
  }
  if (Math.abs(offlineYards) <= 18 && carryYards >= 0 && carryYards <= 350) return 'fairway'
  if (carryYards < 8 && Math.abs(offlineYards) < 6) return 'tee'
  return 'rough'
}

export function golfCallout(result: {
  carryYards: number
  apexFeet: number
  ballSpeedMph: number
  surface: GolfSurface
}): string {
  if (result.surface === 'green') return 'PIN SEEKER!'
  if (result.apexFeet >= 130) return 'BOMBED!'
  if (result.ballSpeedMph >= 155 || result.carryYards >= 270) return 'CRUSHED!'
  if (result.surface === 'fairway') return 'WHACK!'
  if (result.surface === 'bunker') return 'BUNKER!'
  return 'ROUGH!'
}

export function flyGolf(input: GolfShotInput): GolfFlightResult {
  const speed = mphToMps(clamp(input.ballSpeedMph, 1, 230))
  const launch = degToRad(clamp(input.launchAngleDeg, -5, 60))
  const spray = degToRad(clamp(input.sprayAngleDeg, -45, 45))
  const spin = estimateGolfSpin(input)
  const atmosphere = input.atmosphere ?? CALM_AIR
  const startVelocity: Vec3 = {
    x: speed * Math.cos(launch) * Math.cos(spray),
    y: speed * Math.sin(launch),
    z: speed * Math.cos(launch) * Math.sin(spray),
  }

  const flight = integrateFlight(startVelocity, {
    mass: 0.04593,
    radius: 0.02134,
    dragCd: 0.24,
    liftCl: 0.30,
    liftSpinScale: 1.92,
    spinRadPerSec: Math.max(spin.backspinRpm, 0) * ((2 * Math.PI) / 60),
    sidespinRadPerSec: spin.sidespinRpm * ((2 * Math.PI) / 60),
    atmosphere,
    dragCrisis: true,
  })

  const carryYards = metersToYards(Math.max(flight.landing.x, 0))
  const offlineYards = metersToYards(flight.landing.z)
  const surface = golfSurface(carryYards, offlineYards)
  const rolled = simulateBounceRoll({
    landing: flight.landing,
    landingVelocity: flight.landingVelocity,
    surface,
    club: input.club,
    spinRpm: spin.backspinRpm,
  })
  const rest = rolled.rest
  const apexFeet = metersToFeet(flight.apexMeters)
  const resultBase = {
    carryYards,
    apexFeet,
    ballSpeedMph: input.ballSpeedMph,
    surface,
  }

  return {
    carryYards,
    totalYards: metersToYards(Math.max(rest.x, 0)),
    offlineYards,
    totalOfflineYards: metersToYards(rest.z),
    apexFeet,
    ballSpeedMph: input.ballSpeedMph,
    launchAngleDeg: input.launchAngleDeg,
    sprayAngleDeg: input.sprayAngleDeg,
    spinRpm: spin.backspinRpm,
    sidespinRpm: spin.sidespinRpm,
    surface,
    callout: golfCallout(resultBase),
    trajectory: [...flight.trajectory, ...rolled.trajectory.slice(1)],
    flightTime: rolled.rest.t,
    landing: flight.landing,
  }
}
