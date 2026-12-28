import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from stereo import default_rig, make_linear_track, project_point, recover_shot  # noqa: E402


def _project_flight(speed_mph: float, launch_deg: float, spray_deg: float, frames: int = 12):
    rig = default_rig()
    speed = speed_mph * 0.44704
    launch = math.radians(launch_deg)
    spray = math.radians(spray_deg)
    velocity = np.array(
        [
            speed * math.cos(launch) * math.cos(spray),
            speed * math.sin(launch),
            speed * math.cos(launch) * math.sin(spray),
        ]
    )
    start = np.array([0.0, 0.04, 0.0])
    times = np.arange(frames) / 200.0
    track = make_linear_track(start, velocity, times)
    left = []
    right = []
    for point in track:
        cam = np.array([point[2], -point[1], point[0] + 2.4])
        luv, ruv = project_point(rig, cam)
        left.append(luv)
        right.append(ruv)
    recovered = recover_shot(rig, np.vstack(left), np.vstack(right), times)
    return recovered


def test_recovers_driver_speed_launch_and_spray():
    recovered = _project_flight(167.0, 11.0, 2.5)
    assert abs(recovered["speedMph"] - 167.0) < 1.5
    assert abs(recovered["launchDeg"] - 11.0) < 0.6
    assert abs(recovered["sprayDeg"] - 2.5) < 0.6


def test_recovers_baseball_exit_velocity():
    recovered = _project_flight(104.0, 28.0, -6.0)
    assert abs(recovered["speedMph"] - 104.0) < 1.5
    assert abs(recovered["launchDeg"] - 28.0) < 0.6
    assert abs(recovered["sprayDeg"] + 6.0) < 0.6


def test_higher_speed_is_recovered_as_faster():
    slow = _project_flight(90.0, 18.0, 0.0)
    fast = _project_flight(140.0, 18.0, 0.0)
    assert fast["speedMph"] > slow["speedMph"] + 40
