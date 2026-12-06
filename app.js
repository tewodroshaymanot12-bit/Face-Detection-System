// app.js
// Camera + MediaPipe Pose (many people) + tracker (IDs) + drawing + alert.

import { PoseLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { PersonTracker } from "./tracker.js";

const video = document.getElementById("video");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const countEl = document.getElementById("count");
const peopleEl = document.getElementById("people");
const logEl = document.getElementById("log");
const startBtn = document.getElementById("startBtn");
const banner = document.getElementById("banner");

const MAX_PEOPLE = 5;
const tracker = new PersonTracker();
let poseLandmarker = null;
let lastVideoTime = -1;

const CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

async function loadModel() {
  statusEl.textContent = "Loading AI model...";
  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );
  poseLandmarker = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numPoses: MAX_PEOPLE,
  });
}

async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  video.srcObject = stream;
  await video.play();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}

// A different color for each person ID, red when a fall is detected
const COLORS = ["#0a84ff", "#34c759", "#ff9f0a", "#bf5af2", "#64d2ff", "#ffd60a"];
function colorFor(person) {
  if (person.result.state === "FALL_DETECTED") return "#ff3b30";
  return COLORS[(person.id - 1) % COLORS.length];
}

function drawPerson(person) {
  const lm = person.landmarks;
  const color = colorFor(person);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4;

  for (const [a, b] of CONNECTIONS) {
    ctx.beginPath();
    ctx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
    ctx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
    ctx.stroke();
  }

  // Label above the head: "Person 1"
  const label = `Person ${person.id}`;
  const x = lm[0].x * canvas.width;
  const y = Math.max(24, lm[0].y * canvas.height - 24);
  ctx.font = "bold 18px system-ui, sans-serif";
  const w = ctx.measureText(label).width + 14;
  ctx.fillRect(x - w / 2, y - 18, w, 26);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y);
  ctx.textAlign = "start";
}

function beep() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator();
    osc.type = "square";
    osc.frequency.value = 880;
    osc.connect(ac.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ac.close(); }, 700);
  } catch (e) { /* sound not available */ }
}

function onFall(person) {
  banner.textContent = `⚠ PERSON ${person.id} FELL`;
  banner.classList.add("show");
  beep();
  const li = document.createElement("li");
  li.textContent = `Person ${person.id} fell at ${new Date().toLocaleTimeString()}`;
  logEl.prepend(li);
  setTimeout(() => banner.classList.remove("show"), 6000);
  // TODO: send SMS / email / webhook here
}

function showPeople(people) {
  countEl.textContent = people.length;
  peopleEl.innerHTML = "";
  for (const p of people) {
    const li = document.createElement("li");
    li.textContent = `Person ${p.id}: ${p.result.state.replace("_", " ")}`;
    li.style.color = colorFor(p);
    peopleEl.appendChild(li);
  }
}

function loop() {
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const now = performance.now();
    const result = poseLandmarker.detectForVideo(video, now);

    const people = tracker.update(result.landmarks || [], now / 1000);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    people.forEach(drawPerson);
    showPeople(people);
    statusEl.textContent = people.length ? "Watching" : "No person";

    people.forEach((p) => { if (p.result.fallDetected) onFall(p); });
  }
  requestAnimationFrame(loop);
}

startBtn.addEventListener("click", async () => {
  startBtn.disabled = true;
  try {
    await loadModel();
    await startCamera();
    startBtn.style.display = "none";
    loop();
  } catch (err) {
    statusEl.textContent = "Error: " + err.message;
    startBtn.disabled = false;
  }
});
