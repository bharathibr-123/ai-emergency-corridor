"""Real camera-based queue counting for one junction approach.

Two interchangeable detectors:
  * background-difference (default, OpenCV only): compares each frame with an empty-road reference and converts the
    changed area inside the lane polygon into a vehicle count (area / typical car area).
  * YOLO (optional, `pip install ultralytics`, pass --yolo yolov8n.pt): counts detected cars, buses, trucks and
    motorbikes whose centre lies inside the lane polygon.

Run a self-contained demo (synthetic video, no download needed) and push counts to the backend:
    python -m vision.queue_counter --demo --junction J6 --post http://localhost:8000
Use a real clip:
    python -m vision.queue_counter --source traffic.mp4 --junction J6 --roi 260,40,380,340 --car-area 2800
"""
from __future__ import annotations

import argparse
import time

import cv2
import numpy as np

W, H = 640, 360
DEFAULT_ROI = (260, 20, 380, 340)          # x1, y1, x2, y2 of the lane approaching the stop line
CAR_W, CAR_H, GAP = 44, 36, 6              # demo car size (px)


# ------------------------------------------------------------------ detectors
class BackgroundQueueCounter:
    """Counts queued vehicles inside a rectangular lane ROI against an empty-road reference frame."""

    def __init__(self, roi=DEFAULT_ROI, car_area: float = CAR_W * CAR_H, thresh: int = 40, min_blob: int = 400):
        self.roi, self.car_area, self.thresh, self.min_blob = roi, float(car_area), thresh, min_blob
        self.reference = None

    def set_reference(self, frame: np.ndarray) -> None:
        self.reference = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (3, 3), 0)

    def count(self, frame: np.ndarray) -> tuple[int, float]:
        """Return (vehicles in queue, confidence 0..1)."""
        if self.reference is None:
            self.set_reference(frame)
            return 0, 0.5
        x1, y1, x2, y2 = self.roi
        gray = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (3, 3), 0)
        diff = cv2.absdiff(gray[y1:y2, x1:x2], self.reference[y1:y2, x1:x2])
        mask = cv2.threshold(diff, self.thresh, 255, cv2.THRESH_BINARY)[1]
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        n, _, stats, _ = cv2.connectedComponentsWithStats(mask)
        area = sum(int(stats[i, cv2.CC_STAT_AREA]) for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= self.min_blob)
        count = int(round(area / self.car_area))
        err = abs(area / self.car_area - count)         # 0 = blob area is an exact multiple of a car
        return count, round(max(0.3, 1 - err), 2)


class YoloQueueCounter:
    VEHICLE_CLASSES = {2, 3, 5, 7}   # COCO: car, motorcycle, bus, truck

    def __init__(self, weights: str, roi=DEFAULT_ROI, conf: float = 0.35):
        from ultralytics import YOLO  # optional dependency
        self.model, self.roi, self.conf = YOLO(weights), roi, conf

    def count(self, frame: np.ndarray) -> tuple[int, float]:
        x1, y1, x2, y2 = self.roi
        res = self.model(frame, conf=self.conf, verbose=False)[0]
        n, confs = 0, []
        for box in res.boxes:
            if int(box.cls) not in self.VEHICLE_CLASSES:
                continue
            bx1, by1, bx2, by2 = box.xyxy[0].tolist()
            cx, cy = (bx1 + bx2) / 2, (by1 + by2) / 2
            if x1 <= cx <= x2 and y1 <= cy <= y2:
                n += 1
                confs.append(float(box.conf))
        return n, round(float(np.mean(confs)) if confs else 1.0, 2)


# ------------------------------------------------------------------ synthetic demo footage
def render_frame(queued: int, moving_y: float | None = None) -> np.ndarray:
    """One top-down frame: road + lane, `queued` cars stacked back from the stop line, optional moving car."""
    img = np.full((H, W, 3), 70, np.uint8)
    cv2.rectangle(img, (250, 0), (390, H), (95, 95, 95), -1)                      # road
    cv2.line(img, (250, 335), (390, 335), (255, 255, 255), 3)                      # stop line
    for i in range(queued):
        y2 = 330 - i * (CAR_H + GAP)
        if y2 - CAR_H < 0:
            break
        color = [(235, 235, 235), (240, 200, 60), (25, 25, 25), (30, 200, 240), (60, 230, 60)][i % 5]
        cv2.rectangle(img, (298, y2 - CAR_H), (298 + CAR_W, y2), color, -1)
    if moving_y is not None:
        cv2.rectangle(img, (298, int(moving_y) - CAR_H), (298 + CAR_W, int(moving_y)), (200, 200, 40), -1)
    return img


def demo_frames():
    """Yield (frame, true_queue): empty road, queue builds to 7 while red, then discharges on green."""
    for _ in range(15):
        yield render_frame(0), 0
    for q in range(1, 8):
        for _ in range(10):
            yield render_frame(q), q
    for q in range(7, -1, -1):
        for _ in range(10):
            yield render_frame(q), q


# ------------------------------------------------------------------ CLI
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", help="video file or camera index")
    ap.add_argument("--demo", action="store_true", help="use the built-in synthetic junction footage")
    ap.add_argument("--junction", default="J6")
    ap.add_argument("--roi", default=",".join(map(str, DEFAULT_ROI)), help="x1,y1,x2,y2 of the lane")
    ap.add_argument("--car-area", type=float, default=CAR_W * CAR_H, help="typical vehicle area in pixels")
    ap.add_argument("--yolo", help="YOLO weights file (e.g. yolov8n.pt) instead of background difference")
    ap.add_argument("--post", help="backend base URL, e.g. http://localhost:8000")
    ap.add_argument("--token", default="", help="bearer token of a sensor/operator account")
    ap.add_argument("--user", default="", help="sensor account name (password from env EMO_SENSOR_PASSWORD)")
    ap.add_argument("--every", type=int, default=10, help="report every N frames")
    a = ap.parse_args()
    roi = tuple(int(v) for v in a.roi.split(","))
    counter = YoloQueueCounter(a.yolo, roi) if a.yolo else BackgroundQueueCounter(roi, a.car_area)
    if a.demo:
        frames = demo_frames()
    else:
        cap = cv2.VideoCapture(int(a.source) if a.source and a.source.isdigit() else a.source)
        frames = ((f, None) for ok, f in iter(lambda: cap.read(), (False, None)) if ok)
    from vision._post import post_json, resolve_token
    token = resolve_token(a)
    for i, (frame, truth) in enumerate(frames):
        n, conf = counter.count(frame)
        if i % a.every == 0:
            note = f"  (true: {truth})" if truth is not None else ""
            print(f"frame {i:4d}  queue={n}  confidence={conf}{note}")
            if a.post:
                post_json(a.post.rstrip("/") + "/api/sensors/queue",
                          {"junction": a.junction, "queue": n, "confidence": conf,
                           "source": "yolo" if a.yolo else "background-diff"}, token)
            if a.demo:
                time.sleep(0.15)


if __name__ == "__main__":
    main()
