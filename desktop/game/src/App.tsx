import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sounds } from './audio/sfx'
import { applyDerbyResult, createDerbyState, derbyBonusCallout, type DerbyState } from './game/derby'
import { BASEBALL_PRESETS, defaultSliders, GOLF_PRESETS } from './game/presets'
import { CALM_AIR, windLabel, type Atmosphere } from './physics/atmosphere'
import { flyBaseball, type BaseballFlightResult } from './physics/baseball'
import { flyGolf, GOLF_CLUBS, type GolfClub, type GolfFlightResult } from './physics/golf'
import {
  DEFAULT_BALL_STATUS,
  DEFAULT_CAMERA_STATUS,
  TrackerClient,
} from './protocol/socket'
import type {
  BallColor,
  BallLockStatus,
  SportMode,
  TrackerCameraStatus,
} from './protocol/messages'
import { GameView } from './scene/GameView'

interface GolfHistoryRow {
  shot: number
  club: GolfClub
  carry: number
  total: number
  speed: number
  spray: number
}

function formatOffline(yards: number): string {
  if (Math.abs(yards) < 0.5) return '0 YDS'
  return `${Math.abs(yards).toFixed(0)} YDS ${yards > 0 ? 'R' : 'L'}`
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mapRef = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef<GameView | null>(null)
  const trackerRef = useRef<TrackerClient | null>(null)
  const modeRef = useRef<SportMode>('golf')
  const clubRef = useRef<GolfClub>('Driver')
  const flyingRef = useRef(false)
  const derbyRef = useRef<DerbyState>(createDerbyState(1))
  const atmosphereRef = useRef<Atmosphere>(CALM_AIR)

  const [mode, setMode] = useState<SportMode>('golf')
  const [club, setClub] = useState<GolfClub>('Driver')
  const [player, setPlayer] = useState(1)
  const [shotNumber, setShotNumber] = useState(1)
  const [banner, setBanner] = useState('PLACE A BALL DOWN')
  const [callout, setCallout] = useState<string | null>(null)
  const [demoOpen, setDemoOpen] = useState(true)
  const [muted, setMuted] = useState(false)
  const [connected, setConnected] = useState(false)
  const [cameras, setCameras] = useState<TrackerCameraStatus>(DEFAULT_CAMERA_STATUS)
  const [ballLock, setBallLock] = useState<BallLockStatus>(DEFAULT_BALL_STATUS)
  const [ballColor, setBallColor] = useState<BallColor>('yellow')
  const [history, setHistory] = useState<GolfHistoryRow[]>([])
  const [golfResult, setGolfResult] = useState<GolfFlightResult | null>(null)
  const [baseballResult, setBaseballResult] = useState<BaseballFlightResult | null>(null)
  const [derby, setDerby] = useState<DerbyState>(createDerbyState(1))
  const [sliders, setSliders] = useState(defaultSliders('golf'))
  const [titleOpen, setTitleOpen] = useState(true)
  const [loadLabel, setLoadLabel] = useState('Loading course assets')
  const [loadRatio, setLoadRatio] = useState(0)
  const [ready, setReady] = useState(false)
  const [atmosphere, setAtmosphere] = useState<Atmosphere>(CALM_AIR)
  const [quality, setQuality] = useState<'standard' | 'high'>('standard')
  const [combo, setCombo] = useState<{ points: number; mult: number } | null>(null)
  const comboRef = useRef(0)

  modeRef.current = mode
  clubRef.current = club
  derbyRef.current = derby
  atmosphereRef.current = atmosphere

  const fireGolf = useCallback((speedMph: number, launchDeg: number, sprayDeg: number, nextClub = clubRef.current, spinRpm?: number) => {
    if (flyingRef.current) return
    const result = flyGolf({
      ballSpeedMph: speedMph,
      launchAngleDeg: launchDeg,
      sprayAngleDeg: sprayDeg,
      club: nextClub,
      spinRpm,
      atmosphere: atmosphereRef.current,
    })
    flyingRef.current = true
    setGolfResult(result)
    const capture = new URLSearchParams(window.location.search).get('capture')
    setCallout(capture === 'golf' ? `CRUSHED · ${result.carryYards.toFixed(0)} YDS` : null)
    setBanner('TRACKING')
    sounds.golfThwack()
    viewRef.current?.play({
      trajectory: result.trajectory,
      flightTime: result.flightTime,
      totalYards: result.totalYards,
      marker: `${result.totalYards.toFixed(0)} YDS`,
      freezeAt: capture === 'golf' ? 0.30 : undefined,
      onLanded: () => {
        flyingRef.current = false
        const chained = result.surface === 'fairway' || result.surface === 'green'
        comboRef.current = chained ? comboRef.current + 1 : 0
        setCombo(chained ? { points: Math.round(result.carryYards * 10), mult: comboRef.current } : null)
        setCallout(result.callout)
        setBanner('PLACE A NEW BALL DOWN')
        setShotNumber((n) => n + 1)
        setHistory((rows) => [
          {
            shot: rows.length + 1,
            club: nextClub,
            carry: result.carryYards,
            total: result.totalYards,
            speed: result.ballSpeedMph,
            spray: result.offlineYards,
          },
          ...rows,
        ].slice(0, 12))
      },
    })
  }, [])

  const fireBaseball = useCallback((speedMph: number, launchDeg: number, sprayDeg: number, spinRpm?: number) => {
    if (flyingRef.current || derbyRef.current.roundOver) return
    const result = flyBaseball({
      exitVelocityMph: speedMph,
      launchAngleDeg: launchDeg,
      sprayAngleDeg: sprayDeg,
      spinRpm,
      atmosphere: atmosphereRef.current,
    })
    flyingRef.current = true
    setBaseballResult(result)
    const capture = new URLSearchParams(window.location.search).get('capture')
    setCallout(capture === 'baseball' ? `MOONSHOT · ${result.projectedDistanceFt.toFixed(0)} FT` : null)
    setBanner('TRACKING')
    sounds.batCrack()
    viewRef.current?.setScoreboard(
      `HR ${derbyRef.current.homeRuns}    OUTS ${derbyRef.current.outs}/10\nEXIT ${result.exitVelocityMph.toFixed(0)} MPH    DIST ${result.projectedDistanceFt.toFixed(0)} FT`,
    )
    if (capture === 'baseball' && result.judgment === 'HOME RUN') {
      viewRef.current?.burstCelebration()
    }
    viewRef.current?.play({
      trajectory: result.trajectory,
      flightTime: result.flightTime,
      marker: `${result.projectedDistanceFt.toFixed(0)} FT`,
      freezeAt: capture === 'baseball' ? 0.46 : undefined,
      onLanded: () => {
        flyingRef.current = false
        const next = applyDerbyResult(derbyRef.current, result.judgment, result.projectedDistanceFt)
        derbyRef.current = next
        setDerby(next)
        const chained = result.judgment === 'HOME RUN'
        comboRef.current = chained ? comboRef.current + 1 : 0
        setCombo(chained ? { points: Math.round(result.projectedDistanceFt * 4), mult: comboRef.current } : null)
        const bonus = derbyBonusCallout(next)
        setCallout(bonus ?? result.callout)
        if (result.judgment === 'HOME RUN') {
          sounds.homeRun()
          viewRef.current?.burstCelebration()
        }
        setBanner(next.roundOver ? 'ROUND OVER — 10 OUTS' : 'PLACE A NEW BALL DOWN')
        setShotNumber((n) => n + 1)
        viewRef.current?.setScoreboard(
          `HR ${next.homeRuns}    OUTS ${next.outs}/10\nEXIT ${result.exitVelocityMph.toFixed(0)} MPH    DIST ${result.projectedDistanceFt.toFixed(0)} FT`,
          result.judgment === 'HOME RUN' ? result.callout : '',
        )
      },
    })
  }, [])

  const fireCurrent = useCallback(() => {
    if (modeRef.current === 'golf') {
      fireGolf(sliders.speedMph, sliders.launchDeg, sliders.sprayDeg)
    } else {
      fireBaseball(sliders.speedMph, sliders.launchDeg, sliders.sprayDeg)
    }
  }, [fireBaseball, fireGolf, sliders])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let view: GameView | null = null
    let disposed = false
    const onResize = () => view?.resize()
    window.addEventListener('resize', onResize)
    void GameView.create(canvas, (ratio, label) => {
      setLoadRatio(ratio)
      setLoadLabel(label)
    }).then((created) => {
      if (disposed) {
        created.dispose()
        return
      }
      view = created
      viewRef.current = created
      setReady(true)
    })

    const tracker = new TrackerClient({
      onConnection: (isConnected) => {
        setConnected(isConnected)
        if (!isConnected) {
          setCameras('DEMO MODE')
          setBallLock('PLACE BALL')
        }
      },
      onMessage: (message) => {
        if (message.type === 'status') {
          setCameras(message.cameras)
          setBallLock(message.ball)
          if (message.ball === 'BALL LOCKED') sounds.lockChime()
        }
        if (message.type === 'shot') {
          if (message.sport === 'baseball' || modeRef.current === 'baseball') {
            fireBaseball(message.speedMph, message.launchDeg, message.sprayDeg, message.spinRpm)
          } else {
            fireGolf(message.speedMph, message.launchDeg, message.sprayDeg, clubRef.current, message.spinRpm)
          }
        }
      },
    })
    tracker.connect()
    trackerRef.current = tracker

    const params = new URLSearchParams(window.location.search)
    const capture = params.get('capture')
    const startCapture = () => {
      if (capture !== 'golf' && capture !== 'baseball') return
      setTitleOpen(false)
      setDemoOpen(false)
      if (capture === 'baseball') {
        setMode('baseball')
        viewRef.current?.setMode('baseball')
      }
      window.setTimeout(() => {
        if (capture === 'golf') fireGolf(167, 11.2, 1.4, 'Driver')
        else fireBaseball(109, 29, 1)
      }, 800)
    }
    const waitForView = window.setInterval(() => {
      if (!viewRef.current) return
      window.clearInterval(waitForView)
      startCapture()
    }, 100)

    return () => {
      disposed = true
      window.clearInterval(waitForView)
      window.removeEventListener('resize', onResize)
      tracker.disconnect()
      view?.dispose()
    }
  }, [fireBaseball, fireGolf])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('capture')) return
    viewRef.current?.setMode(mode)
    trackerRef.current?.setSport(mode)
    setSliders(defaultSliders(mode))
    setCallout(null)
    setBanner('PLACE A BALL DOWN')
    flyingRef.current = false
  }, [mode])

  useEffect(() => {
    sounds.setMuted(muted)
  }, [muted])

  useEffect(() => {
    viewRef.current?.setQuality(quality)
  }, [quality, ready])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault()
        fireCurrent()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fireCurrent])

  useEffect(() => {
    let raf = 0
    const draw = () => {
      const canvas = mapRef.current
      const view = viewRef.current
      const ctx = canvas?.getContext('2d')
      if (canvas && view && ctx) {
        const mark = view.ballMarker()
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = 'rgba(18, 48, 28, 0.82)'
        ctx.beginPath()
        ctx.arc(74, 74, 68, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#f4f7fb'
        ctx.lineWidth = 3
        ctx.stroke()
        if (mark.mode === 'golf') {
          ctx.fillStyle = '#7dcc4a'
          ctx.fillRect(58, 12, 32, 124)
          ctx.fillStyle = '#f2f2f2'
          ctx.fillRect(70, 16, 8, 8)
        } else {
          ctx.strokeStyle = '#f4f7fb'
          ctx.beginPath()
          ctx.moveTo(74, 118)
          ctx.lineTo(118, 74)
          ctx.lineTo(74, 28)
          ctx.lineTo(30, 74)
          ctx.closePath()
          ctx.stroke()
        }
        const px = mark.mode === 'golf' ? 74 + mark.x * 1.4 : 74 + mark.x * 0.35
        const py = mark.mode === 'golf' ? 120 - mark.z * 0.32 : 118 - mark.z * 0.35
        ctx.fillStyle = '#ffe14a'
        ctx.beginPath()
        ctx.arc(px, py, 4, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [ready])

  const cameraLabel = connected ? cameras : 'DEMO MODE'
  const lockLabel = connected ? ballLock : 'PLACE BALL'

  const golfHud = useMemo(() => golfResult, [golfResult])
  const baseballHud = useMemo(() => baseballResult, [baseballResult])

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" />
      <canvas ref={mapRef} className="minimap" width={148} height={148} />
      {!ready && (
        <div className="loading-screen">
          <strong>RANGE SHOT</strong>
          <span>{loadLabel}</span>
          <div className="loading-bar"><i style={{ width: `${Math.round(loadRatio * 100)}%` }} /></div>
        </div>
      )}

      <header className="topbar">
        <div className="brand">
          <span className="brand-kicker">◆</span>
          <h1>RANGE SHOT</h1>
          <span className="brand-kicker">◆</span>
        </div>
        <div className="mode-switch">
          <button className={mode === 'golf' ? 'active' : ''} onClick={() => setMode('golf')}>
            GOLF MODE
          </button>
          <button className={mode === 'baseball' ? 'active' : ''} onClick={() => setMode('baseball')}>
            HOME RUN DERBY
          </button>
        </div>
        <div className="status-pills">
          <span className="pill">{cameraLabel}</span>
          <span className={`pill ${lockLabel === 'BALL LOCKED' ? 'good' : ''}`}>{lockLabel}</span>
          <button className="pill mute" onClick={() => setMuted((v) => !v)}>
            {muted ? 'MUTED' : 'SOUND ON'}
          </button>
          <button className="pill" onClick={() => setQuality((value) => (value === 'high' ? 'standard' : 'high'))}>
            {quality === 'high' ? 'QUALITY HIGH' : 'QUALITY STD'}
          </button>
        </div>
      </header>

      <div className="color-row">
        {(['yellow', 'white', 'calibrate'] as BallColor[]).map((color) => (
          <button
            key={color}
            className={ballColor === color ? 'active' : ''}
            onClick={() => {
              setBallColor(color)
              if (color === 'calibrate') trackerRef.current?.calibrateColor()
              else trackerRef.current?.setBallColor(color)
            }}
          >
            {color.toUpperCase()}
          </button>
        ))}
        <span className="player-chip">
          PLAYER {player} · SHOT {shotNumber}
        </span>
        <button className="ghost" onClick={() => setPlayer((p) => (p === 1 ? 2 : 1))}>
          SWAP PLAYER
        </button>
      </div>

      {banner && <div className="banner">{banner}</div>}
      <div className="wind-banner">{windLabel(atmosphere)} · {atmosphere.temperatureC.toFixed(0)}°C · {atmosphere.altitudeM.toFixed(0)} M</div>
      {callout && <div className="callout">{callout}</div>}
      {combo && <div className="combo-pop">+{combo.points.toLocaleString()} x{combo.mult}</div>}

      {mode === 'golf' && (
        <section className="hud golf-hud">
          <div className="stat">
            <strong>{golfHud ? golfHud.carryYards.toFixed(0) : '--'}</strong>
            <span>YDS CARRY</span>
          </div>
          <div className="stat">
            <strong>{golfHud ? golfHud.totalYards.toFixed(0) : '--'}</strong>
            <span>YDS TOTAL</span>
          </div>
          <div className="stat">
            <strong>{golfHud ? golfHud.ballSpeedMph.toFixed(0) : '--'}</strong>
            <span>MPH BALL</span>
          </div>
          <div className="stat">
            <strong>{golfHud ? golfHud.launchAngleDeg.toFixed(1) : '--'}</strong>
            <span>LAUNCH °</span>
          </div>
          <div className="stat">
            <strong>{golfHud ? golfHud.apexFeet.toFixed(0) : '--'}</strong>
            <span>APEX FT</span>
          </div>
          <div className="stat">
            <strong>{golfHud ? formatOffline(golfHud.offlineYards) : '--'}</strong>
            <span>OFFLINE</span>
          </div>
        </section>
      )}

      {mode === 'baseball' && (
        <section className="hud baseball-hud">
          <div className="stat">
            <strong>{baseballHud ? baseballHud.exitVelocityMph.toFixed(0) : '--'}</strong>
            <span>EXIT MPH</span>
          </div>
          <div className="stat">
            <strong>{baseballHud ? baseballHud.launchAngleDeg.toFixed(1) : '--'}</strong>
            <span>LAUNCH °</span>
          </div>
          <div className="stat">
            <strong>{baseballHud ? baseballHud.sprayAngleDeg.toFixed(1) : '--'}</strong>
            <span>SPRAY °</span>
          </div>
          <div className="stat">
            <strong>{baseballHud ? baseballHud.projectedDistanceFt.toFixed(0) : '--'}</strong>
            <span>DIST FT</span>
          </div>
          <div className="stat">
            <strong>{baseballHud ? baseballHud.apexFeet.toFixed(0) : '--'}</strong>
            <span>APEX FT</span>
          </div>
          <div className="stat">
            <strong>{derby.homeRuns}</strong>
            <span>HR · {derby.outs}/10 OUTS</span>
          </div>
        </section>
      )}

      {mode === 'golf' && (
        <div className="club-row">
          {GOLF_CLUBS.map((item) => (
            <button key={item} className={club === item ? 'active' : ''} onClick={() => setClub(item)}>
              {item}
            </button>
          ))}
        </div>
      )}

      {mode === 'golf' && history.length > 0 && (
        <table className="history">
          <thead>
            <tr>
              <th>SHOT</th>
              <th>CLUB</th>
              <th>CARRY</th>
              <th>TOTAL</th>
              <th>MPH</th>
              <th>OFFLINE</th>
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.shot}>
                <td>{row.shot}</td>
                <td>{row.club}</td>
                <td>{row.carry.toFixed(0)}</td>
                <td>{row.total.toFixed(0)}</td>
                <td>{row.speed.toFixed(0)}</td>
                <td>{formatOffline(row.spray)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!new URLSearchParams(window.location.search).get('capture') && <aside className={`demo ${demoOpen ? 'open' : ''}`}>
        <button className="demo-toggle" onClick={() => setDemoOpen((v) => !v)}>
          {demoOpen ? 'HIDE DEMO' : 'DEMO PANEL'}
        </button>
        {demoOpen && (
          <div className="demo-body">
            <h2>SIMULATOR</h2>
            <p>Space fires the current sliders. Use this when cameras are offline.</p>
            <div className="preset-grid">
              {mode === 'golf'
                ? GOLF_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setClub(preset.club)
                        fireGolf(preset.speedMph, preset.launchDeg, preset.sprayDeg, preset.club)
                      }}
                    >
                      {preset.label}
                    </button>
                  ))
                : BASEBALL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        fireBaseball(preset.speedMph, preset.launchDeg, preset.sprayDeg)
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
            </div>
            <button className="fire" onClick={fireCurrent}>
              FIRE SHOT
            </button>
            <label>
              Speed {sliders.speedMph.toFixed(0)} mph
              <input
                type="range"
                min={mode === 'golf' ? 60 : 50}
                max={mode === 'golf' ? 200 : 120}
                value={sliders.speedMph}
                onChange={(e) => setSliders({ ...sliders, speedMph: Number(e.target.value) })}
              />
            </label>
            <label>
              Launch {sliders.launchDeg.toFixed(1)}°
              <input
                type="range"
                min={mode === 'golf' ? 4 : 5}
                max={mode === 'golf' ? 40 : 50}
                step={0.1}
                value={sliders.launchDeg}
                onChange={(e) => setSliders({ ...sliders, launchDeg: Number(e.target.value) })}
              />
            </label>
            <label>
              Spray {sliders.sprayDeg.toFixed(1)}°
              <input
                type="range"
                min={-40}
                max={40}
                step={0.1}
                value={sliders.sprayDeg}
                onChange={(e) => setSliders({ ...sliders, sprayDeg: Number(e.target.value) })}
              />
            </label>
            <label>
              Wind {atmosphere.windSpeedMph.toFixed(0)} mph
              <input
                type="range"
                min={0}
                max={30}
                value={atmosphere.windSpeedMph}
                onChange={(e) => setAtmosphere({ ...atmosphere, windSpeedMph: Number(e.target.value) })}
              />
            </label>
            <label>
              Wind from {atmosphere.windFromDeg.toFixed(0)}°
              <input
                type="range"
                min={0}
                max={359}
                value={atmosphere.windFromDeg}
                onChange={(e) => setAtmosphere({ ...atmosphere, windFromDeg: Number(e.target.value) })}
              />
            </label>
            <label>
              Temp {atmosphere.temperatureC.toFixed(0)}°C
              <input
                type="range"
                min={-5}
                max={40}
                value={atmosphere.temperatureC}
                onChange={(e) => setAtmosphere({ ...atmosphere, temperatureC: Number(e.target.value) })}
              />
            </label>
            <label>
              Altitude {atmosphere.altitudeM.toFixed(0)} m
              <input
                type="range"
                min={0}
                max={2500}
                step={50}
                value={atmosphere.altitudeM}
                onChange={(e) => setAtmosphere({ ...atmosphere, altitudeM: Number(e.target.value) })}
              />
            </label>
            {mode === 'baseball' && derby.roundOver && (
              <button
                className="fire"
                onClick={() => {
                  const fresh = createDerbyState(1)
                  derbyRef.current = fresh
                  setDerby(fresh)
                  setBanner('PLACE A BALL DOWN')
                  setCallout(null)
                }}
              >
                NEW DERBY ROUND
              </button>
            )}
          </div>
        )}
      </aside>}

      {titleOpen && (
        <div className="title-overlay">
          <div className="title-card">
            <p className="eyebrow-skip">INDOOR BAY SIMULATOR</p>
            <h2>RANGE SHOT</h2>
            <p>Stylized golf and Home Run Derby for the bay TV. Connect the dual AR0234 tracker or fire demo shots.</p>
            <div className="title-actions">
              <button
                onClick={() => {
                  setMode('golf')
                  setTitleOpen(false)
                }}
              >
                GOLF MODE
              </button>
              <button
                onClick={() => {
                  setMode('baseball')
                  setTitleOpen(false)
                }}
              >
                HOME RUN DERBY
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
