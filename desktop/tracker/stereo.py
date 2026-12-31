"""Stereo geometry, triangulation, and 3D velocity fitting."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

import numpy as np

MPS_TO_MPH = 2.2369362920544


@dataclass
class StereoRig:
    k_left: np.ndarray
    k_right: np.ndarray
    d_left: np.ndarray
    d_right: np.ndarray
    rotation: np.ndarray
    translation: np.ndarray
    baseline_m: float

    @property
    def proj_left(self) -> np.ndarray:
        return self.k_left @ np.hstack([np.eye(3), np.zeros((3, 1))])

    @property
    def proj_right(self) -> np.ndarray:
        rt = np.hstack([self.rotation, self.translation.reshape(3, 1)])
        return self.k_right @ rt


def default_rig(
    width: int = 1280,
    height: int = 720,
    baseline_m: float = 0.22,
    focal_px: float = 980.0,
) -> StereoRig:
    k = np.array(
        [[focal_px, 0.0, width / 2.0], [0.0, focal_px, height / 2.0], [0.0, 0.0, 1.0]],
        dtype=np.float64,
    )
    dist = np.zeros(5, dtype=np.float64)
    rotation = np.eye(3, dtype=np.float64)
    translation = np.array([-baseline_m, 0.0, 0.0], dtype=np.float64)
    return StereoRig(k, k.copy(), dist, dist.copy(), rotation, translation, baseline_m)


def project_point(rig: StereoRig, point_xyz: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    homog = np.append(point_xyz.astype(np.float64), 1.0)
    left = rig.proj_left @ homog
    right = rig.proj_right @ homog
    left_uv = left[:2] / left[2]
    right_uv = right[:2] / right[2]
    return left_uv, right_uv


def triangulate_point(rig: StereoRig, left_uv: np.ndarray, right_uv: np.ndarray) -> np.ndarray:
    pts4 = cv2_triangulate(rig.proj_left, rig.proj_right, left_uv, right_uv)
    return pts4


def cv2_triangulate(
    proj_left: np.ndarray,
    proj_right: np.ndarray,
    left_uv: np.ndarray,
    right_uv: np.ndarray,
) -> np.ndarray:
    import cv2

    left = np.asarray(left_uv, dtype=np.float64).reshape(2, 1)
    right = np.asarray(right_uv, dtype=np.float64).reshape(2, 1)
    homog = cv2.triangulatePoints(proj_left, proj_right, left, right)
    xyz = (homog[:3] / homog[3]).reshape(3)
    return xyz


def triangulate_track(
    rig: StereoRig,
    left_uvs: np.ndarray,
    right_uvs: np.ndarray,
) -> np.ndarray:
    points = [
        triangulate_point(rig, left_uvs[i], right_uvs[i])
        for i in range(len(left_uvs))
    ]
    return np.vstack(points)


def fit_velocity(points_xyz: np.ndarray, times: np.ndarray) -> np.ndarray:
    """Least-squares 3D velocity from timed points. Returns meters/second."""
    t = np.asarray(times, dtype=np.float64)
    xyz = np.asarray(points_xyz, dtype=np.float64)
    t0 = t - t[0]
    a = np.column_stack([t0, np.ones_like(t0)])
    velocity = np.zeros(3, dtype=np.float64)
    for axis in range(3):
        slope, _intercept = np.linalg.lstsq(a, xyz[:, axis], rcond=None)[0]
        velocity[axis] = slope
    return velocity


def velocity_to_launch(velocity_mps: np.ndarray) -> dict[str, float]:
    vx, vy, vz = [float(v) for v in velocity_mps]
    horizontal = float(np.hypot(vx, vz))
    speed = float(np.linalg.norm(velocity_mps))
    launch = float(np.degrees(np.arctan2(vy, max(horizontal, 1e-9))))
    spray = float(np.degrees(np.arctan2(vz, max(vx, 1e-9))))
    return {
        "speedMph": speed * MPS_TO_MPH,
        "launchDeg": launch,
        "sprayDeg": spray,
        "speedMps": speed,
    }


def camera_to_flight_velocity(velocity_cam: np.ndarray) -> np.ndarray:
    """Camera frame is X right, Y down, Z forward. Flight frame is X downrange, Y up, Z right."""
    vx_cam, vy_cam, vz_cam = [float(v) for v in velocity_cam]
    return np.array([vz_cam, -vy_cam, vx_cam], dtype=np.float64)


def recover_shot(
    rig: StereoRig,
    left_uvs: np.ndarray,
    right_uvs: np.ndarray,
    times: np.ndarray,
) -> dict[str, float]:
    points = triangulate_track(rig, left_uvs, right_uvs)
    velocity_cam = fit_velocity(points, times)
    velocity = camera_to_flight_velocity(velocity_cam)
    result = velocity_to_launch(velocity)
    result["points"] = points
    return result


def make_linear_track(
    start_xyz: Iterable[float],
    velocity_xyz: Iterable[float],
    times: Iterable[float],
) -> np.ndarray:
    start = np.asarray(list(start_xyz), dtype=np.float64)
    velocity = np.asarray(list(velocity_xyz), dtype=np.float64)
    return np.vstack([start + velocity * t for t in times])
