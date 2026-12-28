export interface DerbyState {
  outs: number
  maxOuts: number
  homeRuns: number
  longestHrFt: number
  streak: number
  bestStreak: number
  player: number
  players: number
  roundOver: boolean
}

export function createDerbyState(players = 1): DerbyState {
  return {
    outs: 0,
    maxOuts: 10,
    homeRuns: 0,
    longestHrFt: 0,
    streak: 0,
    bestStreak: 0,
    player: 1,
    players: Math.max(1, players),
    roundOver: false,
  }
}

export function applyDerbyResult(
  state: DerbyState,
  judgment: 'HOME RUN' | 'FOUL' | 'WARNING TRACK' | 'OUT',
  distanceFt: number,
): DerbyState {
  if (state.roundOver) return state
  if (judgment === 'FOUL') {
    return { ...state }
  }
  if (judgment === 'HOME RUN') {
    const streak = state.streak + 1
    return {
      ...state,
      homeRuns: state.homeRuns + 1,
      longestHrFt: Math.max(state.longestHrFt, distanceFt),
      streak,
      bestStreak: Math.max(state.bestStreak, streak),
    }
  }
  const outs = state.outs + 1
  const roundOver = outs >= state.maxOuts
  return {
    ...state,
    outs,
    streak: 0,
    roundOver,
  }
}

export function derbyBonusCallout(state: DerbyState): string | null {
  if (state.streak >= 5) return 'ON FIRE!'
  if (state.streak >= 3) return 'HAT TRICK!'
  if (state.homeRuns > 0 && state.streak === 1 && state.homeRuns === 1) return null
  return null
}
