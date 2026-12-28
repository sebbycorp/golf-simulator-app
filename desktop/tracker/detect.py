"""HSV + frame-difference golf/baseball detector."""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

YELLOW_LOW = np.array([18, 80, 80], dtype=np.uint8)
YELLOW_HIGH = np.array([40, 255, 255], dtype=np.uint8)
WHITE_LOW = np.array([0, 0, 185], dtype=np.uint8)
WHITE_HIGH = np.array([180, 60, 255], dtype=np.uint8)


@dataclass
class Detection:
    x: float
    y: float
    radius: float
    circularity: float
    area: float


class BallDetector:
    def __init__(self, color: str = "yellow") -> None:
        self.color = color
        self.custom_low: np.ndarray | None = None
        self.custom_high: np.ndarray | None = None
        self.prev_gray: np.ndarray | None = None

    def set_color(self, color: str) -> None:
        self.color = color

    def calibrate_from_bgr(self, bgr: np.ndarray) -> None:
        hsv = cv2.cvtColor(bgr.reshape(1, 1, 3), cv2.COLOR_BGR2HSV)[0, 0]
        h, s, v = [int(c) for c in hsv]
        self.custom_low = np.array([max(h - 10, 0), max(s - 60, 30), max(v - 60, 30)], dtype=np.uint8)
        self.custom_high = np.array([min(h + 10, 179), 255, 255], dtype=np.uint8)
        self.color = "calibrate"

    def _mask(self, frame: np.ndarray) -> np.ndarray:
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        if self.color == "calibrate" and self.custom_low is not None and self.custom_high is not None:
            mask = cv2.inRange(hsv, self.custom_low, self.custom_high)
        elif self.color == "white":
            mask = cv2.inRange(hsv, WHITE_LOW, WHITE_HIGH)
        else:
            mask = cv2.inRange(hsv, YELLOW_LOW, YELLOW_HIGH)
        mask = cv2.medianBlur(mask, 5)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        return mask

    def detect(self, frame: np.ndarray, motion_gate: bool = False) -> Detection | None:
        mask = self._mask(frame)
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        if motion_gate and self.prev_gray is not None:
            diff = cv2.absdiff(gray, self.prev_gray)
            _, motion = cv2.threshold(diff, 18, 255, cv2.THRESH_BINARY)
            mask = cv2.bitwise_and(mask, motion)
        self.prev_gray = gray

        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        best: Detection | None = None
        best_score = 0.0
        for contour in contours:
            area = float(cv2.contourArea(contour))
            if area < 12 or area > 4000:
                continue
            peri = float(cv2.arcLength(contour, True))
            if peri <= 1:
                continue
            circularity = float(4.0 * np.pi * area / (peri * peri))
            if circularity < 0.55:
                continue
            (x, y), radius = cv2.minEnclosingCircle(contour)
            score = circularity * area
            if score > best_score:
                best_score = score
                best = Detection(float(x), float(y), float(radius), circularity, area)
        return best
