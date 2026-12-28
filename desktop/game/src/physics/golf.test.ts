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

  it('classifies a pin-high shot as green', () => {
    expect(golfSurface(165, 0)).toBe('green')
    expect(golfSurface(120, 4)).toBe('fairway')
    expect(golfSurface(155, 18)).toBe('bunker')
    expect(golfSurface(120, 30)).toBe('rough')
  })
})
