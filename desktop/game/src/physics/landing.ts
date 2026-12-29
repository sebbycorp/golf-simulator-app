import type { GolfClub, GolfSurface } from './golf'
import type { TrajectoryPoint, Vec3 } from './integrate'
import { metersToYards, radToDeg, yardsToMeters } from './units'

export type LandingSurface = GolfSurface | 'grass' | 'dirt'

export interface BounceRollInput {
  landing: TrajectoryPoint
  landingVelocity: Vec3
  surface: LandingSurface
  club?: GolfClub
  spinRpm?: number
  targetTotalYards?: number
  targetOfflineYards?: number
}

export interface BounceRollResult {
  trajectory: TrajectoryPoint[]
  rest: TrajectoryPoint
  bounceCount: number
  restitution: number
  rollYards: number
}

const SURFACE_RESTITUTION: Record<LandingSurface, number> = {
  fairway: 0.4,
  tee: 0.38,
  green: 0.34,
  rough: 0.22,
  bunker: 0.08,
  grass: 0.4,
  dirt: 0.28,
}

const SURFACE_FRICTION: Record<LandingSurface, number> = {
  fairway: 3.4,
  tee: 3.8,
  green: 4.6,
  rough: 7.2,
  bunker: 14,
  grass: 4.2,
  dirt: 5.4,
}

export function descentAngleDeg(velocity: Vec3): number {
  const horizontal = Math.hypot(velocity.x, velocity.z)
  return radToDeg(Math.atan2(Math.abs(velocity.y), Math.max(horizontal, 1e-4)))
}

export function landingRestitution(input: {
  surface: LandingSurface
  descentAngleDeg: number
  spinRpm?: number
  club?: GolfClub
}): number {
  let restitution = SURFACE_RESTITUTION[input.surface]
  const steep = input.descentAngleDeg >= 40
  const highSpin = (input.spinRpm ?? 0) >= 7000
  const wedge = input.club === 'PW' || input.club === '7I'
  if (steep && highSpin && wedge) return Math.min(restitution, 0.1)
  if (steep && highSpin) restitution *= 0.55
  else if (steep) restitution *= 0.78
  return restitution
}

export function simulateBounceRoll(input: BounceRollInput): BounceRollResult {
  const angle = descentAngleDeg(input.landingVelocity)
  const restitution = landingRestitution({
    surface: input.surface,
    descentAngleDeg: angle,
    spinRpm: input.spinRpm,
    club: input.club,
  })
  const friction = SURFACE_FRICTION[input.surface]
  const trajectory: TrajectoryPoint[] = [{ ...input.landing, y: 0 }]
  let x = input.landing.x
  let z = input.landing.z
  let vx = input.landingVelocity.x
  let vz = input.landingVelocity.z
  let vy = Math.abs(input.landingVelocity.y) * restitution
  let y = 0
  let t = input.landing.t
  let bounces = 0
  const dt = 0.016
  const maxHops = restitution < 0.16 ? 2 : 3

  while (bounces < maxHops && trajectory.length < 360) {
    vy -= 9.80665 * dt
    x += vx * dt
    z += vz * dt
    y += vy * dt
    t += dt
    if (y <= 0 && vy <= 0) {
      y = 0
      bounces += 1
      vy = Math.abs(vy) * restitution * 0.72
      vx *= 0.78
      vz *= 0.78
      trajectory.push({ t, x, y: 0, z })
      if (vy <= 0.7) break
      continue
    }
    trajectory.push({ t, x, y: Math.max(y, 0), z })
  }

  y = 0
  let speed = Math.hypot(vx, vz)
  while (speed > 0.35 && trajectory.length < 900) {
    const drop = Math.min(speed, friction * dt)
    const scale = (speed - drop) / speed
    vx *= scale
    vz *= scale
    speed = Math.hypot(vx, vz)
    x += vx * dt
    z += vz * dt
    t += dt
    trajectory.push({ t, x, y: 0, z })
  }

  if (input.targetTotalYards !== undefined) {
    fitRest(trajectory, input.landing, input.targetTotalYards, input.targetOfflineYards)
  }

  const rest = trajectory[trajectory.length - 1]
  const carryYards = metersToYards(Math.max(input.landing.x, 0))
  const restYards = metersToYards(Math.max(rest.x, 0))
  return {
    trajectory,
    rest,
    bounceCount: bounces,
    restitution,
    rollYards: Math.max(restYards - carryYards, 0),
  }
}

function fitRest(
  trajectory: TrajectoryPoint[],
  landing: TrajectoryPoint,
  targetTotalYards: number,
  targetOfflineYards?: number,
): void {
  const targetX = yardsToMeters(targetTotalYards)
  const targetZ = targetOfflineYards === undefined ? trajectory[trajectory.length - 1].z : yardsToMeters(targetOfflineYards)
  const end = trajectory[trajectory.length - 1]
  const spanX = end.x - landing.x
  const spanZ = end.z - landing.z
  for (let i = 1; i < trajectory.length; i += 1) {
    const point = trajectory[i]
    const u = (point.t - landing.t) / Math.max(end.t - landing.t, 1e-4)
    const along = Math.min(Math.max(u, 0), 1)
    if (Math.abs(spanX) > 0.05) {
      point.x = landing.x + (point.x - landing.x) * ((targetX - landing.x) / spanX)
    } else {
      point.x = landing.x + (targetX - landing.x) * along
    }
    if (Math.abs(spanZ) > 0.05) {
      point.z = landing.z + (point.z - landing.z) * ((targetZ - landing.z) / spanZ)
    } else if (targetOfflineYards !== undefined) {
      point.z = landing.z + (targetZ - landing.z) * along
    }
    point.y = Math.max(point.y, 0)
  }
  end.x = targetX
  end.z = targetZ
  end.y = 0
}
