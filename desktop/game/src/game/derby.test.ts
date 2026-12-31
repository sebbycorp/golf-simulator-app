import { describe, expect, it } from 'vitest'
import { applyDerbyResult, createDerbyState, derbyBonusCallout } from './derby'

describe('home run derby rules', () => {
  it('does not count fouls or homers as outs', () => {
    let state = createDerbyState()
    state = applyDerbyResult(state, 'FOUL', 280)
    state = applyDerbyResult(state, 'HOME RUN', 430)
    expect(state.outs).toBe(0)
    expect(state.homeRuns).toBe(1)
    expect(state.longestHrFt).toBe(430)
  })

  it('ends the round after 10 outs', () => {
    let state = createDerbyState()
    for (let i = 0; i < 10; i += 1) {
      state = applyDerbyResult(state, 'OUT', 250)
    }
    expect(state.outs).toBe(10)
    expect(state.roundOver).toBe(true)
    const frozen = applyDerbyResult(state, 'HOME RUN', 500)
    expect(frozen.homeRuns).toBe(0)
  })

  it('tracks streaks and bonus callouts', () => {
    let state = createDerbyState()
    state = applyDerbyResult(state, 'HOME RUN', 410)
    state = applyDerbyResult(state, 'HOME RUN', 420)
    state = applyDerbyResult(state, 'HOME RUN', 405)
    expect(state.streak).toBe(3)
    expect(derbyBonusCallout(state)).toBe('HAT TRICK!')
    state = applyDerbyResult(state, 'WARNING TRACK', 392)
    expect(state.streak).toBe(0)
    expect(state.outs).toBe(1)
  })
})
