import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from detect import BallDetector  # noqa: E402


def test_detects_yellow_ball_on_dark_background():
    frame = np.zeros((240, 320, 3), dtype=np.uint8)
    cv2.circle(frame, (160, 120), 14, (40, 220, 240), -1)
    detector = BallDetector("yellow")
    hit = detector.detect(frame)
    assert hit is not None
    assert abs(hit.x - 160) < 3
    assert abs(hit.y - 120) < 3


def test_ignores_non_circular_blob():
    frame = np.zeros((240, 320, 3), dtype=np.uint8)
    cv2.rectangle(frame, (40, 40), (180, 70), (40, 220, 240), -1)
    detector = BallDetector("yellow")
    assert detector.detect(frame) is None
