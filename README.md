# Fall Detection (JavaScript + Computer Vision)

Detects a fall from your webcam, fully in the browser. No server, no install.

## How it works
1. **MediaPipe Pose** finds up to 5 people and their body joints in every video frame.
1b. `tracker.js` gives each person an ID (Person 1, Person 2...) and keeps it as they move. Each person has their own fall detector.
2. `fallDetector.js` checks three things:
   - the head drops down **fast**,
   - the torso becomes **horizontal** (tilt above 55 degrees),
   - the person **stays down** for 1.5 seconds.
3. All three true -> alert (red banner, beep, log entry).

## Run it
The camera needs a local web server (opening index.html by double-click will not work).

    cd fall-detection
    python -m http.server 8000

Open http://localhost:8000 and press **Start camera**. Needs internet on first load (the model comes from a CDN).

## Tune it
Edit the numbers at the top of `fallDetector.js`:
- too many false alarms -> raise `dropSpeed` or `lyingHoldSeconds`
- missing real falls -> lower `dropSpeed` or `lyingAngle`

## Files
- `index.html` page
- `style.css` look
- `app.js` camera, model, drawing, alert
- `tracker.js` gives each person an ID (Person 1, Person 2...) and keeps it
- `fallDetector.js` the fall decision logic

## Limits
Works best with the whole body in view, side or front camera, good light. A camera pointing straight down will not work well.
