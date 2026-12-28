import { G, RHO, hypot3 } from './units'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface TrajectoryPoint {
  t: number
  x: number
  y: number
  z: number
}

export interface AeroParams {
  mass: number
  radius: number
  dragCd: number
  liftCl: number
  liftSpinScale?: number
  spinRadPerSec: number
  dt?: number
  maxSteps?: number
}

export interface FlightSample {
  trajectory: TrajectoryPoint[]
  apexMeters: number
  landing: TrajectoryPoint
  landingVelocity: Vec3
  flightTime: number
}

function accel(v: Vec3, params: AeroParams): Vec3 {
  const speed = Math.max(hypot3(v.x, v.y, v.z), 0.001)
  const area = Math.PI * params.radius * params.radius
  const drag = 0.5 * RHO * params.dragCd * area * speed * speed
  const spinRatio = (params.radius * params.spinRadPerSec) / speed
  const cl = Math.min((params.liftSpinScale ?? 1.6) * spinRatio, params.liftCl)
  const lift = 0.5 * RHO * cl * area * speed * speed
  const invMass = 1 / params.mass
  return {
    x: -(drag * invMass) * (v.x / speed),
    y: -G - (drag * invMass) * (v.y / speed) + (lift * invMass) * (v.x / speed),
    z: -(drag * invMass) * (v.z / speed),
  }
}

export function integrateFlight(startVelocity: Vec3, params: AeroParams): FlightSample {
  const dt = params.dt ?? 0.004
  const maxSteps = params.maxSteps ?? 20_000
  let pos: Vec3 = { x: 0, y: 0.04, z: 0 }
  let vel: Vec3 = { ...startVelocity }
  const trajectory: TrajectoryPoint[] = [{ t: 0, ...pos }]
  let apexMeters = pos.y
  let time = 0
  let steps = 0

  while (steps < maxSteps) {
    steps += 1
    const a = accel(vel, params)
    const prevY = pos.y
    vel = {
      x: vel.x + a.x * dt,
      y: vel.y + a.y * dt,
      z: vel.z + a.z * dt,
    }
    pos = {
      x: pos.x + vel.x * dt,
      y: pos.y + vel.y * dt,
      z: pos.z + vel.z * dt,
    }
    time += dt
    apexMeters = Math.max(apexMeters, pos.y)

    if (steps % 3 === 0) {
      trajectory.push({ t: time, x: pos.x, y: Math.max(pos.y, 0), z: pos.z })
    }

    if (pos.y <= 0 && steps > 2) {
      const fraction = prevY / Math.max(prevY - pos.y, 1e-6)
      pos = {
        x: pos.x - vel.x * dt * (1 - fraction),
        y: 0,
        z: pos.z - vel.z * dt * (1 - fraction),
      }
      const landing = { t: time, ...pos }
      trajectory.push(landing)
      return {
        trajectory,
        apexMeters,
        landing,
        landingVelocity: { ...vel },
        flightTime: time,
      }
    }
  }

  const landing = { t: time, x: pos.x, y: 0, z: pos.z }
  trajectory.push(landing)
  return {
    trajectory,
    apexMeters,
    landing,
    landingVelocity: { ...vel },
    flightTime: time,
  }
}

export function sampleTrajectory(points: TrajectoryPoint[], time: number): TrajectoryPoint {
  if (points.length === 0) {
    return { t: 0, x: 0, y: 0, z: 0 }
  }
  if (time <= points[0].t) return points[0]
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const next = points[i]
    if (time <= next.t) {
      const span = Math.max(next.t - prev.t, 1e-6)
      const u = (time - prev.t) / span
      return {
        t: time,
        x: prev.x + (next.x - prev.x) * u,
        y: prev.y + (next.y - prev.y) * u,
        z: prev.z + (next.z - prev.z) * u,
      }
    }
  }
  return points[points.length - 1]
}
