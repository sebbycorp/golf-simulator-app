import { integrateFlight, type TrajectoryPoint, type Vec3 } from './integrate'
import { simulateBounceRoll } from './landing'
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
  surface: GolfSurface
  callout: string
  trajectory: TrajectoryPoint[]
  flightTime: number
  landing: TrajectoryPoint
}

export const GOLF_CLUBS: GolfClub[] = ['Driver', '3W', '5I', '7I', 'PW']

export const CLUB_SPIN_RPM: Record<GolfClub, number> = {
  Driver: 2600,
  '3W': 3600,
  '5I': 5000,
  '7I': 7000,
  PW: 9500,
}

export const CLUB_ROLL: Record<GolfClub, number> = {
  Driver: 1.0,
  '3W': 0.78,
  '5I': 0.48,
  '7I': 0.34,
  PW: 0.14,
}

export const PIN_YARDS = 165
export const GREEN_RADIUS_YARDS = 14

const SURFACE_ROLL: Record<GolfSurface, number> = {
  green: 0.42,
  fairway: 0.62,
  rough: 0.28,
  bunker: 0.06,
  tee: 0.5,
}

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

function bounceAndRoll(
  landing: TrajectoryPoint,
  landingVelocity: Vec3,
  club: GolfClub,
  surface: GolfSurface,
): { totalYards: number; totalOfflineYards: number; roll: TrajectoryPoint[] } {
  let x = landing.x
  let z = landing.z
  let vx = landingVelocity.x
  let vz = landingVelocity.z
  let vy = Math.abs(landingVelocity.y) * 0.32
  const roll: TrajectoryPoint[] = [{ t: landing.t, x, y: 0, z }]
  const dt = 0.02
  let t = landing.t
  let bounces = 0

  while (bounces < 3 && vy > 0.6) {
    vy -= 9.80665 * dt
    x += vx * dt
    z += vz * dt
    t += dt
    const height = Math.max(vy * 0.08, 0)
    if (vy <= 0) {
      bounces += 1
      vy = Math.abs(vy) * 0.28
      vx *= 0.72
      vz *= 0.72
    }
    if (roll.length < 80) roll.push({ t, x, y: height, z })
  }

  const speed = Math.hypot(vx, vz)
  const rollMeters = speed * CLUB_ROLL[club] * SURFACE_ROLL[surface] * 1.15
  const dist = Math.hypot(x, z)
  if (dist > 0.001) {
    const scale = (dist + rollMeters) / dist
    x *= scale
    z *= scale
  } else {
    x += rollMeters
  }
  t += 0.45
  roll.push({ t, x, y: 0, z })

  return {
    totalYards: metersToYards(Math.max(x, 0)),
    totalOfflineYards: metersToYards(z),
    roll,
  }
}

export function flyGolf(input: GolfShotInput): GolfFlightResult {
  const speed = mphToMps(clamp(input.ballSpeedMph, 1, 230))
  const launch = degToRad(clamp(input.launchAngleDeg, -5, 60))
  const spray = degToRad(clamp(input.sprayAngleDeg, -45, 45))
  const spinRpm = input.spinRpm ?? CLUB_SPIN_RPM[input.club]
  const startVelocity: Vec3 = {
    x: speed * Math.cos(launch) * Math.cos(spray),
    y: speed * Math.sin(launch),
    z: speed * Math.cos(launch) * Math.sin(spray),
  }

  const flight = integrateFlight(startVelocity, {
    mass: 0.04593,
    radius: 0.02134,
    dragCd: 0.235,
    liftCl: 0.2,
    liftSpinScale: 1.55,
    spinRadPerSec: Math.max(spinRpm, 0) * ((2 * Math.PI) / 60),
  })

  const carryYards = metersToYards(Math.max(flight.landing.x, 0))
  const offlineYards = metersToYards(flight.landing.z)
  const surface = golfSurface(carryYards, offlineYards)
  const modeled = bounceAndRoll(flight.landing, flight.landingVelocity, input.club, surface)
  const rolled = simulateBounceRoll({
    landing: flight.landing,
    landingVelocity: flight.landingVelocity,
    surface,
    club: input.club,
    spinRpm,
    targetTotalYards: modeled.totalYards,
    targetOfflineYards: modeled.totalOfflineYards,
  })
  const apexFeet = metersToFeet(flight.apexMeters)
  const resultBase = {
    carryYards,
    apexFeet,
    ballSpeedMph: input.ballSpeedMph,
    surface,
  }

  return {
    carryYards,
    totalYards: modeled.totalYards,
    offlineYards,
    totalOfflineYards: modeled.totalOfflineYards,
    apexFeet,
    ballSpeedMph: input.ballSpeedMph,
    launchAngleDeg: input.launchAngleDeg,
    sprayAngleDeg: input.sprayAngleDeg,
    spinRpm,
    surface,
    callout: golfCallout(resultBase),
    trajectory: [...flight.trajectory, ...rolled.trajectory.slice(1)],
    flightTime: rolled.rest.t,
    landing: flight.landing,
  }
}
