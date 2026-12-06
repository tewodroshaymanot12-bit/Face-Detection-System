// tracker.js
// Gives each detected person an ID (1, 2, 3...) and keeps it while they move.
// How: every frame, match each detected body to the closest body from the last frame.
// If no match is close enough, it is a new person and gets the next ID.
// IDs are never reused, so "Person 1" always means the same person.

import { FallDetector } from "./fallDetector.js";

export class PersonTracker {
  constructor(options = {}) {
    this.cfg = {
      maxDistance: 0.25,    // max movement between frames (screen width units) to count as same person
      forgetSeconds: 1.5,   // remove a person not seen for this long
      ...options,
    };
    this.tracks = [];       // {id, center, lastSeen, landmarks, detector, result}
    this.nextId = 1;
  }

  // poses: array of landmark-arrays (one per detected person), t: time in seconds
  update(poses, t) {
    const detections = poses.map((lm) => ({ lm, center: this._center(lm) }));
    const used = new Set();

    // Match each existing track to the closest unused detection
    const pairs = [];
    this.tracks.forEach((tr, ti) => {
      detections.forEach((d, di) => {
        pairs.push({ ti, di, dist: Math.hypot(tr.center.x - d.center.x, tr.center.y - d.center.y) });
      });
    });
    pairs.sort((a, b) => a.dist - b.dist);

    const trackDone = new Set();
    for (const p of pairs) {
      if (p.dist > this.cfg.maxDistance) break;
      if (trackDone.has(p.ti) || used.has(p.di)) continue;
      trackDone.add(p.ti);
      used.add(p.di);
      this._apply(this.tracks[p.ti], detections[p.di], t);
    }

    // Unmatched detections = new people
    detections.forEach((d, di) => {
      if (used.has(di)) return;
      const track = { id: this.nextId++, detector: new FallDetector() };
      this._apply(track, d, t);
      this.tracks.push(track);
    });

    // Forget people who disappeared
    this.tracks = this.tracks.filter((tr) => t - tr.lastSeen <= this.cfg.forgetSeconds);

    // Return only the people seen in this frame
    return this.tracks.filter((tr) => tr.lastSeen === t);
  }

  _apply(track, det, t) {
    track.center = det.center;
    track.lastSeen = t;
    track.landmarks = det.lm;
    track.result = track.detector.update(det.lm, t);
  }

  _center(lm) {
    // middle of shoulders and hips = middle of the body
    const pts = [lm[11], lm[12], lm[23], lm[24]];
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / 4,
      y: pts.reduce((s, p) => s + p.y, 0) / 4,
    };
  }
}
