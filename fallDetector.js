// fallDetector.js
// Pure logic: takes pose landmarks frame by frame and decides if a fall happened.
// No camera or UI code here, so it is easy to test and understand.

// MediaPipe Pose landmark numbers we use
const L = { NOSE: 0, L_SHOULDER: 11, R_SHOULDER: 12, L_HIP: 23, R_HIP: 24, L_ANKLE: 27, R_ANKLE: 28 };

export class FallDetector {
  constructor(options = {}) {
    this.cfg = {
      historySeconds: 2.0,        // how much past we remember
      dropSpeed: 0.9,             // body-height units per second: how fast the head must drop
      lyingAngle: 55,             // degrees from vertical: above this = body is horizontal
      lyingHoldSeconds: 1.5,      // must stay down this long to confirm a fall
      cooldownSeconds: 8,         // wait after an alert before alerting again
      ...options,
    };
    this.history = [];            // recent samples: {t, headY, angle, height}
    this.suspectedAt = null;      // time when a fast drop was seen
    this.lyingSince = null;       // time when body became horizontal
    this.lastAlertAt = -Infinity;
    this.state = "NO_PERSON";     // NO_PERSON | STANDING | FALLING | LYING | FALL_DETECTED
  }

  // landmarks: array of {x, y, visibility} (x,y are 0..1, y grows downward)
  // t: time in seconds
  update(landmarks, t) {
    if (!landmarks) {
      this.state = "NO_PERSON";
      this.history = [];
      this.suspectedAt = null;
      this.lyingSince = null;
      return this._result(null);
    }

    const m = this._measure(landmarks);
    this.history.push({ t, ...m });
    while (this.history.length && t - this.history[0].t > this.cfg.historySeconds) {
      this.history.shift();
    }

    // 1) How fast did the head move down? (normalised by body height)
    const speed = this._headDropSpeed(m.height);

    // 2) Is the body horizontal right now?
    const isHorizontal = m.angle > this.cfg.lyingAngle;

    // 3) Fast drop -> suspect a fall
    if (speed > this.cfg.dropSpeed) {
      this.suspectedAt = t;
      this.state = "FALLING";
    }

    // 4) Track how long the person stays horizontal
    if (isHorizontal) {
      if (this.lyingSince === null) this.lyingSince = t;
    } else {
      this.lyingSince = null;
    }

    // 5) Decide. A real fall = fast drop recently + now lying + stayed down
    const dropWasRecent = this.suspectedAt !== null && t - this.suspectedAt < 3;
    const stayedDown = this.lyingSince !== null && t - this.lyingSince >= this.cfg.lyingHoldSeconds;
    let fallDetected = false;

    if (dropWasRecent && stayedDown && t - this.lastAlertAt > this.cfg.cooldownSeconds) {
      fallDetected = true;
      this.lastAlertAt = t;
      this.state = "FALL_DETECTED";
    } else if (this.state !== "FALL_DETECTED" || t - this.lastAlertAt > 3) {
      if (isHorizontal) this.state = "LYING";
      else if (!(dropWasRecent && this.state === "FALLING")) this.state = "STANDING";
    }

    return this._result(m, fallDetected, speed);
  }

  // ---- helpers ----

  _measure(lm) {
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const shoulder = mid(lm[L.L_SHOULDER], lm[L.R_SHOULDER]);
    const hip = mid(lm[L.L_HIP], lm[L.R_HIP]);
    const ankle = mid(lm[L.L_ANKLE], lm[L.R_ANKLE]);

    // Torso tilt: angle between shoulder->hip line and the vertical.
    // 0 deg = upright, 90 deg = lying flat.
    const dx = hip.x - shoulder.x;
    const dy = hip.y - shoulder.y;
    const angle = Math.abs((Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI);

    // Body "height" on screen, used so speed does not depend on camera distance.
    const height = Math.max(0.15, Math.hypot(shoulder.x - ankle.x, shoulder.y - ankle.y));

    return { headY: lm[L.NOSE].y, angle, height, shoulder, hip };
  }

  _headDropSpeed(bodyHeight) {
    if (this.history.length < 2) return 0;
    // Compare now with the sample about 0.4 seconds ago
    const now = this.history[this.history.length - 1];
    let past = this.history[0];
    for (const s of this.history) {
      if (now.t - s.t <= 0.4) { past = s; break; }
    }
    const dt = now.t - past.t;
    if (dt < 0.1) return 0;
    return (now.headY - past.headY) / bodyHeight / dt; // positive = moving down
  }

  _result(m, fallDetected = false, speed = 0) {
    return {
      state: this.state,
      fallDetected,
      angle: m ? Math.round(m.angle) : 0,
      speed: Number(speed.toFixed(2)),
    };
  }
}
