import { describe, expect, it } from 'vitest'
import { fenceDistanceFt, flyBaseball } from './baseball'

describe('baseball flight physics', () => {
  it('uses 400 ft in center and 330 ft down the lines', () => {
    expect(fenceDistanceFt(0)).toBeCloseTo(400, 5)
    expect(fenceDistanceFt(45)).toBeCloseTo(330, 5)
    expect(fenceDistanceFt(-45)).toBeCloseTo(330, 5)
  })

  it('calls a crushed ball over the fence a home run', () => {
    const shot = flyBaseball({
      exitVelocityMph: 108,
      launchAngleDeg: 28,
      sprayAngleDeg: 2,
    })
    expect(shot.projectedDistanceFt).toBeGreaterThan(400)
    expect(shot.judgment).toBe('HOME RUN')
    expect(shot.isOut).toBe(false)
  })

  it('calls a ball outside the foul lines foul', () => {
    const shot = flyBaseball({
      exitVelocityMph: 95,
      launchAngleDeg: 22,
      sprayAngleDeg: 52,
    })
    expect(shot.judgment).toBe('FOUL')
    expect(shot.isOut).toBe(false)
  })

  it('calls a short fly ball an out', () => {
    const shot = flyBaseball({
      exitVelocityMph: 78,
      launchAngleDeg: 38,
      sprayAngleDeg: 4,
    })
    expect(shot.judgment).toBe('OUT')
    expect(shot.isOut).toBe(true)
    expect(shot.projectedDistanceFt).toBeLessThan(360)
    expect(shot.trajectory.some((point) => point.t > shot.landing.t && point.y > 0.15)).toBe(true)
    expect(shot.trajectory[shot.trajectory.length - 1].y).toBe(0)
    expect(shot.flightTime).toBeGreaterThan(shot.landing.t)
  })

  it('bounces a low liner off the outfield wall', () => {
    const shot = flyBaseball({
      exitVelocityMph: 108,
      launchAngleDeg: 15,
      sprayAngleDeg: 0,
    })
    expect(shot.wallHit).toBe(true)
    expect(shot.judgment).not.toBe('HOME RUN')
    expect(shot.landing.x).toBeLessThan(122)
  })

  it('increases projected distance with exit velocity', () => {
    const soft = flyBaseball({ exitVelocityMph: 85, launchAngleDeg: 27, sprayAngleDeg: 0 })
    const hard = flyBaseball({ exitVelocityMph: 108, launchAngleDeg: 27, sprayAngleDeg: 0 })
    expect(hard.projectedDistanceFt).toBeGreaterThan(soft.projectedDistanceFt)
  })
})
