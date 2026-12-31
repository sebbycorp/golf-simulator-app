import { describe, expect, it } from 'vitest'
import { encodeCommand, parseTrackerMessage } from './messages'

describe('tracker websocket messages', () => {
  it('parses a golf shot payload', () => {
    const msg = parseTrackerMessage(
      JSON.stringify({
        type: 'shot',
        sport: 'golf',
        speedMph: 114,
        launchDeg: 16.2,
        sprayDeg: -1.5,
      }),
    )
    expect(msg).toEqual({
      type: 'shot',
      sport: 'golf',
      speedMph: 114,
      launchDeg: 16.2,
      sprayDeg: -1.5,
      spinRpm: undefined,
    })
  })

  it('accepts snake_case baseball aliases', () => {
    const msg = parseTrackerMessage({
      type: 'shot',
      sport: 'baseball',
      speed_mph: 104,
      launch_deg: 27,
      spray_deg: 6,
    })
    expect(msg?.type).toBe('shot')
    if (msg?.type === 'shot') {
      expect(msg.sport).toBe('baseball')
      expect(msg.speedMph).toBe(104)
    }
  })

  it('parses live status', () => {
    const msg = parseTrackerMessage({
      type: 'status',
      cameras: 'DUAL AR0234 200FPS',
      ball: 'BALL LOCKED',
    })
    expect(msg).toMatchObject({
      type: 'status',
      cameras: 'DUAL AR0234 200FPS',
      ball: 'BALL LOCKED',
    })
  })

  it('rejects malformed shots', () => {
    expect(parseTrackerMessage('not-json')).toBeNull()
    expect(parseTrackerMessage({ type: 'shot', sport: 'golf' })).toBeNull()
  })

  it('encodes tracker commands', () => {
    expect(JSON.parse(encodeCommand({ type: 'set_sport', sport: 'baseball' }))).toEqual({
      type: 'set_sport',
      sport: 'baseball',
    })
  })
})
