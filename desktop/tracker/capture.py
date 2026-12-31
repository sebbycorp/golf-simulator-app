"""Cross-platform camera capture with single-camera fallback."""

from __future__ import annotations

import platform
import threading
import time
from dataclasses import dataclass

import cv2
import numpy as np


def backend_candidates() -> list[int]:
    system = platform.system()
    if system == "Darwin":
        return [cv2.CAP_AVFOUNDATION, cv2.CAP_ANY]
    if system == "Windows":
        return [cv2.CAP_DSHOW, cv2.CAP_MSMF, cv2.CAP_ANY]
    return [cv2.CAP_V4L2, cv2.CAP_ANY]


def open_camera(index: int, width: int = 1280, height: int = 720, fps: int = 200) -> cv2.VideoCapture | None:
    for backend in backend_candidates():
        cap = cv2.VideoCapture(index, backend)
        if not cap.isOpened():
            cap.release()
            continue
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        cap.set(cv2.CAP_PROP_FPS, fps)
        cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
        ok, _ = cap.read()
        if ok:
            return cap
        cap.release()
    return None


def list_cameras(max_index: int = 6) -> list[int]:
    found: list[int] = []
    for index in range(max_index):
        cap = open_camera(index)
        if cap is not None:
            found.append(index)
            cap.release()
    return found


@dataclass
class FramePacket:
    t: float
    frame: np.ndarray
    camera: str


class CameraWorker(threading.Thread):
    def __init__(self, capture: cv2.VideoCapture, name: str) -> None:
        super().__init__(daemon=True)
        self.capture = capture
        self.camera_name = name
        self.latest: FramePacket | None = None
        self.running = True
        self.lock = threading.Lock()

    def run(self) -> None:
        while self.running:
            ok, frame = self.capture.read()
            if not ok:
                time.sleep(0.001)
                continue
            packet = FramePacket(time.perf_counter(), frame, self.camera_name)
            with self.lock:
                self.latest = packet

    def read(self) -> FramePacket | None:
        with self.lock:
            return self.latest

    def stop(self) -> None:
        self.running = False
        self.capture.release()


class StereoCapture:
    def __init__(self) -> None:
        self.left: CameraWorker | None = None
        self.right: CameraWorker | None = None
        self.mode = "DEMO MODE"

    def start(self, left_index: int = 0, right_index: int = 1) -> str:
        left_cap = open_camera(left_index)
        right_cap = open_camera(right_index) if right_index != left_index else None
        if left_cap is None and right_cap is None:
            self.mode = "DEMO MODE"
            return self.mode
        if left_cap is None and right_cap is not None:
            left_cap, right_cap = right_cap, None
        assert left_cap is not None
        self.left = CameraWorker(left_cap, "L")
        self.left.start()
        if right_cap is not None:
            self.right = CameraWorker(right_cap, "R")
            self.right.start()
            self.mode = "DUAL AR0234 200FPS"
        else:
            self.mode = "SINGLE CAM"
        return self.mode

    def read_pair(self) -> tuple[FramePacket | None, FramePacket | None]:
        left = self.left.read() if self.left else None
        right = self.right.read() if self.right else None
        return left, right

    def stop(self) -> None:
        if self.left:
            self.left.stop()
        if self.right:
            self.right.stop()
