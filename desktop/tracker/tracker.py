#!/usr/bin/env python3
"""Dual AR0234 stereo tracker with WebSocket broadcast on ws://localhost:8765."""

from __future__ import annotations

import argparse
import asyncio
import json
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

from capture import StereoCapture
from detect import BallDetector
from simulate import synthetic_shot_message
from state_machine import ShotStateMachine
from stereo import StereoRig, default_rig, recover_shot

try:
    import websockets
    from websockets.server import serve
except ImportError as exc:  # pragma: no cover
    raise SystemExit("Install tracker requirements: pip install -r requirements.txt") from exc

CALIB_PATH = Path(__file__).with_name("stereo_calib.json")


def load_rig() -> StereoRig:
    if not CALIB_PATH.exists():
        return default_rig()
    data = json.loads(CALIB_PATH.read_text())
    return StereoRig(
        k_left=np.array(data["k_left"], dtype=np.float64),
        k_right=np.array(data["k_right"], dtype=np.float64),
        d_left=np.array(data["d_left"], dtype=np.float64),
        d_right=np.array(data["d_right"], dtype=np.float64),
        rotation=np.array(data["rotation"], dtype=np.float64),
        translation=np.array(data["translation"], dtype=np.float64),
        baseline_m=float(data.get("baseline_m", 0.22)),
    )


class TrackerApp:
    def __init__(self, simulate: bool = False) -> None:
        self.simulate = simulate
        self.sport = "golf"
        self.color = "yellow"
        self.clients: set[Any] = set()
        self.machine = ShotStateMachine(sport=self.sport)
        self.detector_l = BallDetector(self.color)
        self.detector_r = BallDetector(self.color)
        self.capture = StereoCapture()
        self.rig = load_rig()
        self.camera_status = "DEMO MODE"
        self.loop: asyncio.AbstractEventLoop | None = None
        self.running = True

    def status_payload(self, message: str | None = None) -> dict[str, Any]:
        payload = {
            "type": "status",
            "cameras": self.camera_status,
            "ball": self.machine.status_ball() if not self.simulate else "PLACE BALL",
            "sport": self.sport,
            "color": self.color,
        }
        if message:
            payload["message"] = message
        return payload

    async def broadcast(self, payload: dict[str, Any]) -> None:
        if not self.clients:
            return
        raw = json.dumps(payload)
        stale = []
        for client in list(self.clients):
            try:
                await client.send(raw)
            except Exception:
                stale.append(client)
        for client in stale:
            self.clients.discard(client)

    def emit(self, payload: dict[str, Any]) -> None:
        if self.loop is None:
            return
        asyncio.run_coroutine_threadsafe(self.broadcast(payload), self.loop)

    async def handler(self, websocket: Any) -> None:
        self.clients.add(websocket)
        await websocket.send(json.dumps(self.status_payload("connected")))
        try:
            async for raw in websocket:
                await self.handle_command(raw)
        finally:
            self.clients.discard(websocket)

    async def handle_command(self, raw: str) -> None:
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            return
        kind = msg.get("type")
        if kind == "set_sport":
            self.sport = "baseball" if msg.get("sport") == "baseball" else "golf"
            self.machine.set_sport(self.sport)
            await self.broadcast(self.status_payload())
        elif kind == "set_ball_color":
            color = msg.get("color", "yellow")
            if color in {"yellow", "white", "calibrate"}:
                self.color = color
                self.detector_l.set_color(color)
                self.detector_r.set_color(color)
            await self.broadcast(self.status_payload())
        elif kind == "calibrate_color":
            self.color = "calibrate"
            await self.broadcast(self.status_payload("sample the ball in view"))
        elif kind == "trigger_sim_shot":
            shot = synthetic_shot_message(
                self.sport,
                float(msg.get("speedMph", 114 if self.sport == "golf" else 104)),
                float(msg.get("launchDeg", 16 if self.sport == "golf" else 28)),
                float(msg.get("sprayDeg", 0)),
            )
            await self.broadcast({"type": "status", "cameras": self.camera_status, "ball": "TRACKING"})
            await self.broadcast(shot)
            await self.broadcast(self.status_payload())

    def start_cameras(self) -> None:
        if self.simulate:
            self.camera_status = "DEMO MODE"
            return
        self.camera_status = self.capture.start()
        if self.camera_status == "DEMO MODE":
            self.simulate = True

    def camera_loop(self) -> None:
        last_status = 0.0
        while self.running:
            if self.simulate:
                time.sleep(0.05)
                continue
            left, right = self.capture.read_pair()
            if left is None:
                time.sleep(0.002)
                continue
            motion = self.sport == "baseball" or self.machine.state == "tracking"
            det_l = self.detector_l.detect(left.frame, motion_gate=motion)
            det_r = self.detector_r.detect(right.frame, motion_gate=motion) if right is not None else None
            left_xy = (det_l.x, det_l.y) if det_l else None
            right_xy = (det_r.x, det_r.y) if det_r else None
            event = self.machine.update(left.t, left_xy, right_xy)
            now = time.perf_counter()
            if now - last_status > 0.1:
                self.emit(self.status_payload())
                last_status = now
            if event == "shot":
                shot = self.measure_shot()
                if shot:
                    self.emit({"type": "status", "cameras": self.camera_status, "ball": "TRACKING", "sport": self.sport})
                    self.emit(shot)
                    self.machine.reset()
                    self.emit(self.status_payload())

    def measure_shot(self) -> dict[str, Any] | None:
        samples = [s for s in self.machine.samples if s.left and s.right]
        if len(samples) < 5:
            # Single-camera fallback: estimate speed from pixel motion only.
            lefts = [s for s in self.machine.samples if s.left]
            if len(lefts) < 5:
                return None
            dt = max(lefts[-1].t - lefts[0].t, 1e-3)
            dx = lefts[-1].left[0] - lefts[0].left[0]
            dy = lefts[0].left[1] - lefts[-1].left[1]
            speed_mph = min(max((abs(dx) / dt) * 0.18, 20.0), 200.0)
            launch = float(np.degrees(np.arctan2(dy, max(abs(dx), 1e-3))))
            return {
                "type": "shot",
                "sport": self.sport,
                "speedMph": round(speed_mph, 2),
                "launchDeg": round(launch, 2),
                "sprayDeg": 0.0,
            }
        times = np.array([s.t for s in samples], dtype=np.float64)
        left = np.array([s.left for s in samples], dtype=np.float64)
        right = np.array([s.right for s in samples], dtype=np.float64)
        recovered = recover_shot(self.rig, left, right, times)
        return {
            "type": "shot",
            "sport": self.sport,
            "speedMph": round(float(recovered["speedMph"]), 2),
            "launchDeg": round(float(recovered["launchDeg"]), 2),
            "sprayDeg": round(float(recovered["sprayDeg"]), 2),
        }

    async def run(self, host: str, port: int) -> None:
        self.loop = asyncio.get_running_loop()
        self.start_cameras()
        worker = threading.Thread(target=self.camera_loop, daemon=True)
        worker.start()
        async with serve(self.handler, host, port):
            print(f"Tracker WebSocket on ws://{host}:{port}  cameras={self.camera_status}  simulate={self.simulate}")
            await asyncio.Future()


def main() -> None:
    parser = argparse.ArgumentParser(description="Range Shot dual-camera tracker")
    parser.add_argument("--simulate", action="store_true", help="Stream synthetic shots; no cameras required")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    app = TrackerApp(simulate=args.simulate)
    try:
        asyncio.run(app.run(args.host, args.port))
    except KeyboardInterrupt:
        app.running = False
        app.capture.stop()


if __name__ == "__main__":
    main()
