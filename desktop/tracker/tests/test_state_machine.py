import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from state_machine import ShotStateMachine  # noqa: E402


def test_golf_rejects_short_hand_placement_then_locks():
    sm = ShotStateMachine(sport="golf")
    t = 0.0
    # Moving hand/ball for 0.2s should not lock.
    for i in range(8):
        sm.update(t, (100 + i * 3, 80), (90 + i * 3, 80))
        t += 0.025
    assert sm.state in {"searching", "locking"}
    # Stationary hold for >0.4s locks.
    for _ in range(20):
        sm.update(t, (130.0, 80.0), (120.0, 80.0))
        t += 0.025
    assert sm.state == "locked"
    assert sm.status_ball() == "BALL LOCKED"


def test_golf_launch_emits_shot_after_track_window():
    sm = ShotStateMachine(sport="golf")
    t = 0.0
    for _ in range(20):
        sm.update(t, (200.0, 120.0), (188.0, 120.0))
        t += 0.025
    assert sm.state == "locked"
    event = None
    x = 200.0
    for _ in range(16):
        x += 12
        event = sm.update(t, (x, 118.0), (x - 12, 118.0)) or event
        t += 0.005
    assert event == "shot"


def test_baseball_triggers_on_motion_without_stationary_lock():
    sm = ShotStateMachine(sport="baseball")
    t = 0.0
    sm.update(t, (300.0, 200.0), (286.0, 200.0))
    t += 0.01
    event = None
    x = 300.0
    for _ in range(16):
        x += 14
        event = sm.update(t, (x, 190.0), (x - 14, 190.0)) or event
        t += 0.005
    assert event == "shot"
