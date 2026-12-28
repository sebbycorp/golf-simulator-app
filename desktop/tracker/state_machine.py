"""Golf and baseball shot state machines."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class TrackSample:
    t: float
    left: tuple[float, float] | None
    right: tuple[float, float] | None


@dataclass
class ShotStateMachine:
    sport: str = "golf"
    lock_hold_s: float = 0.40
    move_px: float = 8.0
    max_track: int = 15
    state: str = "searching"
    locked_at: float | None = None
    lock_xy: tuple[float, float] | None = None
    samples: list[TrackSample] = field(default_factory=list)
    last_seen: float | None = None

    def reset(self) -> None:
        self.state = "searching"
        self.locked_at = None
        self.lock_xy = None
        self.samples = []
        self.last_seen = None

    def set_sport(self, sport: str) -> None:
        self.sport = sport
        self.reset()

    def status_ball(self) -> str:
        if self.state == "locked":
            return "BALL LOCKED"
        if self.state == "tracking":
            return "TRACKING"
        if self.state == "searching":
            return "PLACE BALL"
        return "PLACE BALL"

    def update(
        self,
        t: float,
        left_xy: tuple[float, float] | None,
        right_xy: tuple[float, float] | None = None,
    ) -> str | None:
        """Advance the machine. Returns 'shot' when a launch window is complete."""
        seen = left_xy is not None
        if self.sport == "golf":
            return self._update_golf(t, left_xy, right_xy, seen)
        return self._update_baseball(t, left_xy, right_xy, seen)

    def _update_golf(
        self,
        t: float,
        left_xy: tuple[float, float] | None,
        right_xy: tuple[float, float] | None,
        seen: bool,
    ) -> str | None:
        if self.state == "searching":
            if seen and left_xy is not None:
                self.state = "locking"
                self.locked_at = t
                self.lock_xy = left_xy
                self.last_seen = t
            return None

        if self.state == "locking":
            if not seen or left_xy is None or self.lock_xy is None or self.locked_at is None:
                self.reset()
                return None
            drift = _dist(left_xy, self.lock_xy)
            if drift > 6.0:
                # Hand placement or rolling ball: restart the hold timer.
                self.locked_at = t
                self.lock_xy = left_xy
                return None
            if t - self.locked_at >= self.lock_hold_s:
                self.state = "locked"
            return None

        if self.state == "locked":
            if not seen or left_xy is None or self.lock_xy is None:
                if self.last_seen is not None and t - self.last_seen > 0.08:
                    self.reset()
                return None
            self.last_seen = t
            if _dist(left_xy, self.lock_xy) >= self.move_px:
                self.state = "tracking"
                self.samples = [TrackSample(t, left_xy, right_xy)]
            return None

        if self.state == "tracking":
            self.samples.append(TrackSample(t, left_xy, right_xy))
            if len(self.samples) >= 5 and (left_xy is None or len(self.samples) >= self.max_track):
                self.state = "searching"
                return "shot"
            if left_xy is None and len(self.samples) >= 5:
                self.state = "searching"
                return "shot"
        return None

    def _update_baseball(
        self,
        t: float,
        left_xy: tuple[float, float] | None,
        right_xy: tuple[float, float] | None,
        seen: bool,
    ) -> str | None:
        if self.state in {"searching", "locking", "locked"}:
            if seen and left_xy is not None:
                if self.lock_xy is not None and _dist(left_xy, self.lock_xy) >= self.move_px:
                    self.state = "tracking"
                    self.samples = [TrackSample(t, left_xy, right_xy)]
                else:
                    self.state = "locked"
                    self.lock_xy = left_xy
                    self.last_seen = t
            return None

        if self.state == "tracking":
            self.samples.append(TrackSample(t, left_xy, right_xy))
            if len(self.samples) >= 5 and (not seen or len(self.samples) >= self.max_track):
                self.state = "searching"
                self.lock_xy = None
                return "shot"
        return None


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return float(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5)
