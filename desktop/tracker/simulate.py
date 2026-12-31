"""Synthetic stereo shots for end-to-end testing without cameras."""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from stereo import default_rig, project_point, recover_shot

MPH_TO_MPS = 0.44704


def launch_velocity(speed_mph: float, launch_deg: float, spray_deg: float) -> np.ndarray:
    speed = speed_mph * MPH_TO_MPS
    launch = math.radians(launch_deg)
    spray = math.radians(spray_deg)
    vx = speed * math.cos(launch) * math.cos(spray)
    vy = speed * math.sin(launch)
    vz = speed * math.cos(launch) * math.sin(spray)
    return np.array([vx, vy, vz], dtype=np.float64)


def synthesize_shot(
    speed_mph: float = 114.0,
    launch_deg: float = 16.2,
    spray_deg: float = 1.5,
    frames: int = 10,
    fps: float = 200.0,
    start_xyz: tuple[float, float, float] = (0.0, 0.04, 2.4),
) -> dict[str, Any]:
    rig = default_rig()
    velocity = launch_velocity(speed_mph, launch_deg, spray_deg)
    times = np.arange(frames, dtype=np.float64) / fps
    left = []
    right = []
    start = np.array(start_xyz, dtype=np.float64)
    # Camera looks along +Z; ball flies mainly +X (downrange) with Y up.
    for t in times:
        point = start + velocity * t
        # Convert flight coords (downrange X, up Y, lateral Z) into camera coords (X right, Y down, Z forward).
        cam = np.array([point[2], -point[1], point[0] + 2.4], dtype=np.float64)
        luv, ruv = project_point(rig, cam)
        left.append(luv)
        right.append(ruv)
    recovered = recover_shot(rig, np.vstack(left), np.vstack(right), times)
    recovered.pop("points", None)
    return recovered


def synthetic_shot_message(
    sport: str,
    speed_mph: float,
    launch_deg: float,
    spray_deg: float,
) -> dict[str, Any]:
    recovered = synthesize_shot(speed_mph, launch_deg, spray_deg)
    return {
        "type": "shot",
        "sport": sport,
        "speedMph": round(float(recovered["speedMph"]), 2),
        "launchDeg": round(float(recovered["launchDeg"]), 2),
        "sprayDeg": round(float(recovered["sprayDeg"]), 2),
    }
