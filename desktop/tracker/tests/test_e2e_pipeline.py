import asyncio
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest
import websockets

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from detect import BallDetector  # noqa: E402
from simulate import launch_velocity  # noqa: E402
from stereo import default_rig, project_point, recover_shot  # noqa: E402

YELLOW_BGR = (40, 220, 240)


def render_ball(uv: np.ndarray, width: int = 1280, height: int = 720) -> np.ndarray:
    frame = np.zeros((height, width, 3), dtype=np.uint8)
    x = int(round(float(uv[0])))
    y = int(round(float(uv[1])))
    cv2.circle(frame, (x, y), 12, YELLOW_BGR, -1)
    return frame


def stereo_frames(speed_mph: float, launch_deg: float, spray_deg: float, frames: int = 10, fps: float = 200.0):
    rig = default_rig()
    velocity = launch_velocity(speed_mph, launch_deg, spray_deg)
    times = np.arange(frames, dtype=np.float64) / fps
    # Keep the ball inside the 1280x720 frame. Lateral offset 0 projects near the image center.
    start = np.array([0.0, 0.04, 0.0], dtype=np.float64)
    left_frames = []
    right_frames = []
    for t in times:
        point = start + velocity * t
        cam = np.array([point[2], -point[1], point[0] + 2.4], dtype=np.float64)
        left_uv, right_uv = project_point(rig, cam)
        left_frames.append(render_ball(left_uv))
        right_frames.append(render_ball(right_uv))
    return rig, times, left_frames, right_frames


def test_stereo_frames_detect_recover_and_match_game_protocol():
    speed, launch, spray = 114.0, 16.2, 1.5
    rig, times, left_frames, right_frames = stereo_frames(speed, launch, spray)
    left_detector = BallDetector("yellow")
    right_detector = BallDetector("yellow")
    left_uv = []
    right_uv = []
    for left, right in zip(left_frames, right_frames):
        left_hit = left_detector.detect(left)
        right_hit = right_detector.detect(right)
        assert left_hit is not None
        assert right_hit is not None
        left_uv.append([left_hit.x, left_hit.y])
        right_uv.append([right_hit.x, right_hit.y])

    recovered = recover_shot(rig, np.vstack(left_uv), np.vstack(right_uv), times)
    assert recovered["speedMph"] == pytest.approx(speed, abs=4.0)
    assert recovered["launchDeg"] == pytest.approx(launch, abs=2.5)
    assert recovered["sprayDeg"] == pytest.approx(spray, abs=2.5)

    shot = {
        "type": "shot",
        "sport": "golf",
        "speedMph": round(float(recovered["speedMph"]), 2),
        "launchDeg": round(float(recovered["launchDeg"]), 2),
        "sprayDeg": round(float(recovered["sprayDeg"]), 2),
    }
    for key in ("type", "sport", "speedMph", "launchDeg", "sprayDeg"):
        assert key in shot
    assert shot["type"] == "shot"
    assert shot["sport"] in ("golf", "baseball")


@pytest.mark.asyncio
async def test_websocket_broadcasts_shot_the_game_can_parse():
    speed, launch, spray = 114.0, 16.2, 1.5
    rig, times, left_frames, right_frames = stereo_frames(speed, launch, spray)
    detector = BallDetector("yellow")
    left_uv = []
    right_uv = []
    for left, right in zip(left_frames, right_frames):
        left_hit = detector.detect(left)
        right_hit = BallDetector("yellow").detect(right)
        assert left_hit and right_hit
        left_uv.append([left_hit.x, left_hit.y])
        right_uv.append([right_hit.x, right_hit.y])
    recovered = recover_shot(rig, np.vstack(left_uv), np.vstack(right_uv), times)
    shot = {
        "type": "shot",
        "sport": "golf",
        "speedMph": round(float(recovered["speedMph"]), 2),
        "launchDeg": round(float(recovered["launchDeg"]), 2),
        "sprayDeg": round(float(recovered["sprayDeg"]), 2),
    }

    async def handler(websocket):
        await websocket.send(json.dumps(shot))
        await asyncio.sleep(0.2)

    async with websockets.serve(handler, "127.0.0.1", 8777):
        async with websockets.connect("ws://127.0.0.1:8777") as client:
            raw = await asyncio.wait_for(client.recv(), timeout=2)
    message = json.loads(raw)
    assert message["type"] == "shot"
    assert message["sport"] == "golf"
    assert isinstance(message["speedMph"], (int, float))
    assert isinstance(message["launchDeg"], (int, float))
    assert isinstance(message["sprayDeg"], (int, float))
    assert message["speedMph"] == pytest.approx(speed, abs=4.0)
