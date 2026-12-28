#!/usr/bin/env python3
"""Stereo checkerboard calibration and quick baseline/scale calibration."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from capture import open_camera

OUT = Path(__file__).with_name("stereo_calib.json")


def save_calib(payload: dict) -> None:
    OUT.write_text(json.dumps(payload, indent=2))
    print(f"Wrote {OUT}")


def checkerboard_calibrate(left_index: int, right_index: int, cols: int, rows: int, square_mm: float) -> None:
    cap_l = open_camera(left_index)
    cap_r = open_camera(right_index)
    if cap_l is None or cap_r is None:
        raise SystemExit("Need two cameras for checkerboard stereo calibration.")

    pattern = (cols, rows)
    objp = np.zeros((rows * cols, 3), np.float32)
    objp[:, :2] = np.mgrid[0:cols, 0:rows].T.reshape(-1, 2)
    objp *= square_mm / 1000.0

    obj_points = []
    img_l = []
    img_r = []
    print("Press SPACE to capture a pair, C to finish, Q to abort.")
    image_size = None
    while True:
        ok_l, frame_l = cap_l.read()
        ok_r, frame_r = cap_r.read()
        if not (ok_l and ok_r):
            continue
        vis = np.hstack([frame_l, frame_r])
        cv2.imshow("stereo calibrate", vis)
        key = cv2.waitKey(1) & 0xFF
        if key == ord("q"):
            break
        if key == ord("c") and len(obj_points) >= 8:
            break
        if key != 32:
            continue
        gray_l = cv2.cvtColor(frame_l, cv2.COLOR_BGR2GRAY)
        gray_r = cv2.cvtColor(frame_r, cv2.COLOR_BGR2GRAY)
        found_l, corners_l = cv2.findChessboardCorners(gray_l, pattern)
        found_r, corners_r = cv2.findChessboardCorners(gray_r, pattern)
        if not (found_l and found_r):
            print("Checkerboard not found in both cameras.")
            continue
        term = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.001)
        corners_l = cv2.cornerSubPix(gray_l, corners_l, (11, 11), (-1, -1), term)
        corners_r = cv2.cornerSubPix(gray_r, corners_r, (11, 11), (-1, -1), term)
        obj_points.append(objp)
        img_l.append(corners_l)
        img_r.append(corners_r)
        image_size = gray_l.shape[::-1]
        print(f"Captured pair {len(obj_points)}")

    cap_l.release()
    cap_r.release()
    cv2.destroyAllWindows()
    if image_size is None or len(obj_points) < 8:
        raise SystemExit("Need at least 8 valid stereo pairs.")

    _, k1, d1, _, _ = cv2.calibrateCamera(obj_points, img_l, image_size, None, None)
    _, k2, d2, _, _ = cv2.calibrateCamera(obj_points, img_r, image_size, None, None)
    flags = cv2.CALIB_FIX_INTRINSIC
    _, _, _, _, _, r, t, _, _ = cv2.stereoCalibrate(
        obj_points, img_l, img_r, k1, d1, k2, d2, image_size, flags=flags
    )
    save_calib(
        {
            "mode": "checkerboard",
            "k_left": k1.tolist(),
            "k_right": k2.tolist(),
            "d_left": d1.reshape(-1).tolist(),
            "d_right": d2.reshape(-1).tolist(),
            "rotation": r.tolist(),
            "translation": t.reshape(-1).tolist(),
            "baseline_m": float(np.linalg.norm(t)),
            "image_size": list(image_size),
        }
    )


def quick_calibrate(camera_index: int, baseline_mm: float, known_mm: float) -> None:
    cap = open_camera(camera_index)
    if cap is None:
        raise SystemExit("No camera found for quick calibration.")
    clicks: list[tuple[int, int]] = []

    def on_mouse(event, x, y, _flags, _param) -> None:
        if event == cv2.EVENT_LBUTTONDOWN and len(clicks) < 2:
            clicks.append((x, y))

    print("Click two points of known distance in the hitting zone, then press C.")
    cv2.namedWindow("quick calibrate")
    cv2.setMouseCallback("quick calibrate", on_mouse)
    frame = None
    while True:
        ok, frame = cap.read()
        if not ok:
            continue
        vis = frame.copy()
        for pt in clicks:
            cv2.circle(vis, pt, 6, (0, 255, 255), -1)
        if len(clicks) == 2:
            cv2.line(vis, clicks[0], clicks[1], (0, 255, 255), 2)
        cv2.imshow("quick calibrate", vis)
        key = cv2.waitKey(1) & 0xFF
        if key == ord("q"):
            break
        if key == ord("c") and len(clicks) == 2:
            break
    cap.release()
    cv2.destroyAllWindows()
    if frame is None or len(clicks) < 2:
        raise SystemExit("Quick calibration cancelled.")
    pixel_dist = float(np.hypot(clicks[0][0] - clicks[1][0], clicks[0][1] - clicks[1][1]))
    meters_per_pixel = (known_mm / 1000.0) / max(pixel_dist, 1e-6)
    h, w = frame.shape[:2]
    focal = 0.5 * w / np.tan(np.deg2rad(35))
    k = [[focal, 0, w / 2], [0, focal, h / 2], [0, 0, 1]]
    save_calib(
        {
            "mode": "quick",
            "k_left": k,
            "k_right": k,
            "d_left": [0, 0, 0, 0, 0],
            "d_right": [0, 0, 0, 0, 0],
            "rotation": np.eye(3).tolist(),
            "translation": [-baseline_mm / 1000.0, 0, 0],
            "baseline_m": baseline_mm / 1000.0,
            "meters_per_pixel": meters_per_pixel,
            "known_mm": known_mm,
            "pixel_distance": pixel_dist,
        }
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Calibrate the Range Shot stereo bar")
    parser.add_argument("--quick", action="store_true", help="2-minute baseline + scale calibration")
    parser.add_argument("--left", type=int, default=0)
    parser.add_argument("--right", type=int, default=1)
    parser.add_argument("--cols", type=int, default=9)
    parser.add_argument("--rows", type=int, default=6)
    parser.add_argument("--square-mm", type=float, default=25.0)
    parser.add_argument("--baseline-mm", type=float, default=220.0)
    parser.add_argument("--known-mm", type=float, default=215.9, help="Known length between clicked points")
    args = parser.parse_args()
    if args.quick:
        quick_calibrate(args.left, args.baseline_mm, args.known_mm)
    else:
        checkerboard_calibrate(args.left, args.right, args.cols, args.rows, args.square_mm)


if __name__ == "__main__":
    main()
