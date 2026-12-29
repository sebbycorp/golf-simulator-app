import { describe, expect, it } from 'vitest'
import { flyGolf, golfSurface } from './golf'

describe('golf flight physics', () => {
  it('returns the same carry for the same input', () => {
    const input = {
      ballSpeedMph: 150,
      launchAngleDeg: 12,
      sprayAngleDeg: 0,
      club: 'Driver' as const,
    }
    const a = flyGolf(input)
    const b = flyGolf(input)
    expect(a.carryYards).toBeCloseTo(b.carryYards, 6)
    expect(a.totalYards).toBeGreaterThanOrEqual(a.carryYards)
  })

  it('carries farther when ball speed increases', () => {
    const slow = flyGolf({
      ballSpeedMph: 120,
      launchAngleDeg: 12,
      sprayAngleDeg: 0,
      club: 'Driver',
    })
    const fast = flyGolf({
      ballSpeedMph: 165,
      launchAngleDeg: 12,
      sprayAngleDeg: 0,
      club: 'Driver',
    })
    expect(fast.carryYards).toBeGreaterThan(slow.carryYards)
  })

  it('lands right of the target line for positive spray', () => {
    const shot = flyGolf({
      ballSpeedMph: 140,
      launchAngleDeg: 14,
      sprayAngleDeg: 8,
      club: '3W',
    })
    expect(shot.offlineYards).toBeGreaterThan(4)
  })

  it('produces a realistic driver carry window', () => {
    const shot = flyGolf({
      ballSpeedMph: 167,
      launchAngleDeg: 11,
      sprayAngleDeg: 0,
      club: 'Driver',
    })
    expect(shot.carryYards).toBeGreaterThan(230)
    expect(shot.carryYards).toBeLessThan(340)
    expect(shot.apexFeet).toBeGreaterThan(70)
  })

  it('carries a 150 mph driver about 250 to 270 yards', () => {
    const shot = flyGolf({
      ballSpeedMph: 150,
      launchAngleDeg: 11,
      sprayAngleDeg: 0,
      club: 'Driver',
    })
    expect(shot.carryYards).toBeGreaterThanOrEqual(250)
    expect(shot.carryYards).toBeLessThanOrEqual(270)
  })

  it('carries a 120 mph 7-iron about 160 to 170 yards', () => {
    const shot = flyGolf({
      ballSpeedMph: 120,
      launchAngleDeg: 17,
      sprayAngleDeg: 0,
      club: '7I',
    })
    expect(shot.carryYards).toBeGreaterThanOrEqual(160)
    expect(shot.carryYards).toBeLessThanOrEqual(170)
  })

  it('curves a fade right and a draw left', () => {
    const fade = flyGolf({
      ballSpeedMph: 150,
      launchAngleDeg: 12,
      sprayAngleDeg: 8,
      club: 'Driver',
    })
    const straight = flyGolf({
      ballSpeedMph: 150,
      launchAngleDeg: 12,
      sprayAngleDeg: 8,
      club: 'Driver',
      sidespinRpm: 0,
    })
    const draw = flyGolf({
      ballSpeedMph: 122,
      launchAngleDeg: 14.2,
      sprayAngleDeg: -11,
      club: '5I',
    })
    expect(fade.sidespinRpm).toBeGreaterThan(0)
    expect(fade.offlineYards).toBeGreaterThan(straight.offlineYards + 8)
    expect(draw.sidespinRpm).toBeLessThan(0)
    expect(draw.offlineYards).toBeLessThan(-8)
  })

  it('shortens a drive into the wind and lengthens it downwind', () => {
    const base = {
      ballSpeedMph: 150,
      launchAngleDeg: 11,
      sprayAngleDeg: 0,
      club: 'Driver' as const,
    }
    const calm = flyGolf(base)
    const head = flyGolf({
      ...base,
      atmosphere: { temperatureC: 20, altitudeM: 0, windSpeedMph: 15, windFromDeg: 0 },
    })
    const tail = flyGolf({
      ...base,
      atmosphere: { temperatureC: 20, altitudeM: 0, windSpeedMph: 15, windFromDeg: 180 },
    })
    expect(head.carryYards).toBeLessThan(calm.carryYards - 8)
    expect(tail.carryYards).toBeGreaterThan(calm.carryYards + 4)
  })

  it('carries farther at altitude than at sea level', () => {
    const base = {
      ballSpeedMph: 150,
      launchAngleDeg: 11,
      sprayAngleDeg: 0,
      club: 'Driver' as const,
    }
    const sea = flyGolf(base)
    const high = flyGolf({
      ...base,
      atmosphere: { temperatureC: 20, altitudeM: 1600, windSpeedMph: 0, windFromDeg: 0 },
    })
    expect(high.carryYards).toBeGreaterThan(sea.carryYards + 4)
  })

  it('classifies a pin-high shot as green', () => {
    expect(golfSurface(165, 0)).toBe('green')
    expect(golfSurface(120, 4)).toBe('fairway')
    expect(golfSurface(155, 18)).toBe('bunker')
    expect(golfSurface(120, 30)).toBe('rough')
  })
})
