import { describe, expect, it } from 'vitest'
import { golfHeight } from '../scene/golfWorld'
import { flyGolf } from './golf'
import { descentAngleDeg, landingRestitution, simulateBounceRoll } from './landing'
import { metersToYards, yardsToMeters } from './units'

describe('landing bounce and roll', () => {
  it('uses fairway restitution between 0.35 and 0.45 and less on rough', () => {
    const fairway = landingRestitution({ surface: 'fairway', descentAngleDeg: 28, spinRpm: 2600, club: 'Driver' })
    const rough = landingRestitution({ surface: 'rough', descentAngleDeg: 28, spinRpm: 2600, club: 'Driver' })
    expect(fairway).toBeGreaterThanOrEqual(0.35)
    expect(fairway).toBeLessThanOrEqual(0.45)
    expect(rough).toBeLessThan(fairway)
  })

  it('checks a steep high-spin wedge up with very little bounce', () => {
    const wedge = landingRestitution({ surface: 'fairway', descentAngleDeg: 48, spinRpm: 9500, club: 'PW' })
    const driver = landingRestitution({ surface: 'fairway', descentAngleDeg: 32, spinRpm: 2600, club: 'Driver' })
    expect(wedge).toBeLessThanOrEqual(0.12)
    expect(wedge).toBeLessThan(driver)
  })

  it('rolls a driver farther than a wedge and stops at the modeled total', () => {
    const driver = flyGolf({ ballSpeedMph: 167, launchAngleDeg: 11.2, sprayAngleDeg: 1.4, club: 'Driver' })
    const wedge = flyGolf({ ballSpeedMph: 92, launchAngleDeg: 46, sprayAngleDeg: 0, club: 'PW' })
    expect(driver.totalYards - driver.carryYards).toBeGreaterThan(wedge.totalYards - wedge.carryYards)
    expect(driver.totalYards).toBeGreaterThan(driver.carryYards)

    const rest = driver.trajectory[driver.trajectory.length - 1]
    expect(metersToYards(rest.x)).toBeCloseTo(driver.totalYards, 1)
    expect(metersToYards(rest.x) - driver.carryYards).toBeCloseTo(driver.totalYards - driver.carryYards, 1)
    expect(wedge.trajectory[wedge.trajectory.length - 1].x).toBeCloseTo(yardsToMeters(wedge.totalYards), 1)
  })

  it('keeps every bounce and roll sample on or above the turf', () => {
    const shot = flyGolf({ ballSpeedMph: 150, launchAngleDeg: 13, sprayAngleDeg: 2, club: '3W' })
    const landingIndex = shot.trajectory.findIndex((point) => point.t >= shot.landing.t)
    for (const point of shot.trajectory.slice(Math.max(landingIndex, 0))) {
      expect(point.y).toBeGreaterThanOrEqual(0)
      const terrain = golfHeight(point.z, point.x)
      const ballY = terrain + point.y + 0.11
      expect(ballY).toBeGreaterThanOrEqual(terrain + 0.11 - 1e-6)
    }
  })

  it('rolls farther on the fairway than in the rough, and checks a spun wedge on the green', () => {
    const landing = { t: 5, x: 150, y: 0, z: 0 }
    const fairway = simulateBounceRoll({
      landing,
      landingVelocity: { x: 28, y: -16, z: 0 },
      surface: 'fairway',
      club: 'Driver',
      spinRpm: 2500,
    })
    const rough = simulateBounceRoll({
      landing,
      landingVelocity: { x: 28, y: -16, z: 0 },
      surface: 'rough',
      club: 'Driver',
      spinRpm: 2500,
    })
    const green = simulateBounceRoll({
      landing,
      landingVelocity: { x: 16, y: -22, z: 0 },
      surface: 'green',
      club: 'PW',
      spinRpm: 9200,
    })
    expect(fairway.rollYards).toBeGreaterThan(rough.rollYards + 4)
    expect(green.rollYards).toBeLessThan(fairway.rollYards)
    expect(green.rollYards).toBeLessThan(12)
  })

  it('makes two or three hops before the roll-out', () => {
    const rolled = simulateBounceRoll({
      landing: { t: 5, x: 200, y: 0, z: 2 },
      landingVelocity: { x: 42, y: -18, z: 1.2 },
      surface: 'fairway',
      club: 'Driver',
      spinRpm: 2600,
    })
    expect(rolled.bounceCount).toBeGreaterThanOrEqual(2)
    expect(rolled.bounceCount).toBeLessThanOrEqual(3)
    expect(rolled.trajectory.some((point) => point.y > 0.4)).toBe(true)
    expect(rolled.rest.y).toBe(0)
    expect(descentAngleDeg({ x: 42, y: -18, z: 1.2 })).toBeGreaterThan(20)
  })
})
