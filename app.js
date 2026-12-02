/* =========================================================
   EASY CUSTOMIZATION — Edit any text here if you'd like
   ========================================================= */
const CONFIG = {
  recipientName: "Iantè",
  act3Eyebrow: "For Iantè",
  act3Headline: "told you mine would be better",
  noteHeading: "Hey Iantè,",
  noteBody:
    "Proper one for you — with your actual favorite flowers. Tap the tulips whenever you want a little calm.",
  noteSignoff: "— Brown",
};

/* =========================================================
   DOM REFERENCES
   ========================================================= */
const appEl = document.getElementById("app");
const canvas = document.getElementById("garden-canvas");
const ctx = canvas.getContext("2d");

const act1UI = document.getElementById("act1-ui");
const act2UI = document.getElementById("act2-ui");
const act3UI = document.getElementById("act3-ui");
const progressDots = Array.from(document.querySelectorAll("#progress-dots .dot"));

const holdBtn = document.getElementById("reveal-hold-btn");
const holdRing = document.getElementById("hold-ring-progress");
const holdHint = document.getElementById("hold-hint");

const replayBtn = document.getElementById("replay-btn");
const soundBtn = document.getElementById("sound-btn");
const soundOnIcon = document.getElementById("sound-on-icon");
const soundOffIcon = document.getElementById("sound-off-icon");

const breezeBtn = document.getElementById("breeze-btn");
const themeBtn = document.getElementById("theme-btn");
const themeLabel = document.getElementById("theme-label");
const noteBtn = document.getElementById("note-btn");

const noteModal = document.getElementById("note-modal");
const noteBackdrop = document.getElementById("note-backdrop");
const noteClose = document.getElementById("note-close");

// Apply custom text
document.title = `For ${CONFIG.recipientName}`;
document.getElementById("tulip-eyebrow").textContent = CONFIG.act3Eyebrow;
document.getElementById("tulip-headline").textContent = CONFIG.act3Headline;
document.getElementById("note-title").textContent = CONFIG.noteHeading;
document.getElementById("note-body").textContent = CONFIG.noteBody;
document.getElementById("note-signoff").textContent = CONFIG.noteSignoff;

/* =========================================================
   SOFT WEB AUDIO CHIMES (iOS-safe, unlocks on first tap)
   ========================================================= */
let audioCtx = null;
let soundEnabled = true;
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

function unlockAudio() {
  if (!soundEnabled) return;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playChime(index = 0, duration = 0.75, gainPeak = 0.08) {
  if (!soundEnabled) return;
  unlockAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const freq = PENTATONIC[index % PENTATONIC.length];

  const osc = audioCtx.createOscillator();
  const overtone = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);

  overtone.type = "triangle";
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  const overtoneGain = audioCtx.createGain();
  overtoneGain.gain.setValueAtTime(0.22, now);

  osc.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + duration + 0.05);
  overtone.stop(now + duration + 0.05);
}

function playChord() {
  [0, 2, 4, 5].forEach((n, idx) => {
    setTimeout(() => playChime(n, 1.1, 0.06), idx * 75);
  });
}

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundOnIcon.classList.toggle("hidden", !soundEnabled);
  soundOffIcon.classList.toggle("hidden", soundEnabled);
  if (soundEnabled) {
    unlockAudio();
    playChime(2, 0.45, 0.06);
  }
});

/* =========================================================
   STATE & VIEWPORT
   ========================================================= */
let width = 0;
let height = 0;
let dpr = 1;
let currentAct = 1; // 1 = normal flowers, 2 = question, 3 = tulips
let actStartTime = performance.now();
let isNight = false;
let act1TransitionScheduled = false;
let wiltStarted = false;
let wiltProgress = 0;
let wiltTimer = null;
let wiltUIShown = false;

const plantModeBtnEl = document.getElementById("plant-mode-btn");
const tulipEyebrowEl = document.getElementById("tulip-eyebrow");
const tulipHeadlineEl = document.getElementById("tulip-headline");
const tulipSubhintEl = document.querySelector(".tulip-subhint");

function lerpHex(hexA, hexB, t) {
  const clampT = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * clampT);
  const g = Math.round(ag + (bg - ag) * clampT);
  const bl = Math.round(ab + (bb - ab) * clampT);
  return `rgb(${r}, ${g}, ${bl})`;
}

let particles = [];
let fireflies = [];
let normalFlowers = [];
let tulips = [];

const pointer = {
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  lastX: 0,
  movedDist: 0,
};

function resizeCanvas() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (normalFlowers.length === 0) {
    initNormalFlowers();
  }
  if (tulips.length === 0) {
    initTulips();
  }
  if (fireflies.length === 0) {
    initFireflies();
  }
}

window.addEventListener("resize", resizeCanvas);

/* =========================================================
   ACT 1: DETAILED NORMAL FLOWERS (COSMOS / DAISIES)
   ========================================================= */
function initNormalFlowers() {
  const specs = [
    { rx: -0.25, ry: -0.24, scale: 0.92, petals: 9, colorA: "#f7b2c4", colorB: "#fce1e8", center: "#f3b743", delay: 0.05 },
    { rx: -0.12, ry: -0.34, scale: 1.02, petals: 10, colorA: "#f29cb4", colorB: "#fbd3de", center: "#f5be49", delay: 0.18 },
    { rx: 0.0, ry: -0.29, scale: 1.08, petals: 10, colorA: "#ffffff", colorB: "#f8dce5", center: "#f4b942", delay: 0.3 },
    { rx: 0.13, ry: -0.35, scale: 0.98, petals: 9, colorA: "#f6b79f", colorB: "#fde4da", center: "#e8a535", delay: 0.42 },
    { rx: 0.25, ry: -0.23, scale: 0.9, petals: 9, colorA: "#e6a7c8", colorB: "#f9e3ef", center: "#f3b743", delay: 0.54 },
  ];

  normalFlowers = specs.map((s, i) => ({
    index: i,
    ...s,
    awakened: false,
    sway: 0,
    swayVel: 0,
    pulse: 0,
    pulseVel: 0,
    bloomExtra: 0,
    headX: 0,
    headY: 0,
    hitRadius: 46,
  }));
}

function getBouquetBase() {
  const baseX = width * 0.5;
  const baseY = currentAct === 1 ? height * 0.67 : height * 0.68;
  const spread = Math.min(width, 460);
  const reach = Math.min(height * 0.72, 620);
  return { baseX, baseY, spread, reach };
}

function drawNormalFlower(f, tSec, elapsed) {
  const { baseX, baseY, spread, reach } = getBouquetBase();

  const growT = Math.max(0, Math.min(1, (elapsed - f.delay) / 0.85));
  const growEase = 1 - Math.pow(1 - growT, 3);
  const bloomT = Math.max(0, Math.min(1, (elapsed - (f.delay + 0.35)) / 0.75));
  const bloomEase = 1 - Math.pow(1 - bloomT, 3);

  const idleSway = Math.sin(tSec * 1.35 + f.index * 1.3) * 0.032;
  const angleOffset = f.sway + idleSway;

  const targetX = baseX + f.rx * spread;
  const targetY = baseY + f.ry * reach;

  const dx = targetX - baseX;
  const dy = targetY - baseY;
  const len = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  const curLen = len * growEase;
  const curAngle = baseAngle + angleOffset;

  const headX = baseX + Math.cos(curAngle) * curLen;
  const headY = baseY + Math.sin(curAngle) * curLen;
  f.headX = headX;
  f.headY = headY;

  const ctrlX = baseX + Math.cos(baseAngle + angleOffset * 0.45) * (curLen * 0.52) + f.rx * 18;
  const ctrlY = baseY + Math.sin(baseAngle + angleOffset * 0.45) * (curLen * 0.52);

  // Stem with subtle gradient & highlight
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, headX, headY);
  const stemGrad = ctx.createLinearGradient(baseX, baseY, headX, headY);
  stemGrad.addColorStop(0, "#467549");
  stemGrad.addColorStop(1, "#6da36e");
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 4.4;
  ctx.lineCap = "round";
  ctx.stroke();

  // Two leaves + delicate side bud along stem (evaluated on the quadratic Bezier curve)
  if (growEase > 0.35) {
    const leafScale = Math.min(1, (growEase - 0.35) / 0.5);
    const drawStemLeaf = (tLeaf, side, sizeMul) => {
      const inv = 1 - tLeaf;
      const lx = inv * inv * baseX + 2 * inv * tLeaf * ctrlX + tLeaf * tLeaf * headX;
      const ly = inv * inv * baseY + 2 * inv * tLeaf * ctrlY + tLeaf * tLeaf * headY;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(curAngle + Math.PI / 2 + side * 0.62);
      ctx.scale(leafScale * sizeMul, leafScale * sizeMul);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 16, -15, side * 36, -3);
      ctx.quadraticCurveTo(side * 16, 13, 0, 0);
      const leafGrad = ctx.createLinearGradient(0, 0, side * 36, 0);
      leafGrad.addColorStop(0, "#48744b");
      leafGrad.addColorStop(1, "#82b87f");
      ctx.fillStyle = leafGrad;
      ctx.fill();

      // Leaf midrib vein
      ctx.beginPath();
      ctx.moveTo(2 * side, 0);
      ctx.quadraticCurveTo(side * 17, -3, side * 31, -2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    };

    const mainSide = f.index % 2 === 0 ? -1 : 1;
    drawStemLeaf(0.48, mainSide, 1.0);
    drawStemLeaf(0.68, -mainSide, 0.72);
  }

  if (bloomEase <= 0.02) {
    ctx.restore();
    return;
  }

  // Blossom head
  const scale = f.scale * (0.3 + 0.7 * bloomEase) * (1 + f.pulse * 0.14) * (Math.min(width, 430) / 390);
  const petalLen = (36 + f.bloomExtra * 5) * scale;
  const petalWidth = (14 + f.bloomExtra * 1.5) * scale;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(angleOffset * 0.6);

  // Soft depth shadow behind blossom
  ctx.save();
  ctx.shadowColor = "rgba(90, 42, 58, 0.14)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.arc(0, 0, petalLen * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.01)";
  ctx.fill();
  ctx.restore();

  // Awakened soft golden aura
  if (f.awakened) {
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, petalLen * 1.55);
    aura.addColorStop(0, "rgba(255, 214, 130, 0.5)");
    aura.addColorStop(0.55, "rgba(247, 154, 180, 0.22)");
    aura.addColorStop(1, "rgba(255, 214, 130, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, petalLen * 1.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper to draw a ring of petals
  const drawPetalRing = (count, lenMul, widMul, angleOff, isInner) => {
    const pLen = petalLen * lenMul;
    const pWid = petalWidth * widMul;
    for (let p = 0; p < count; p++) {
      const a = (p / count) * Math.PI * 2 + angleOff;
      ctx.save();
      ctx.rotate(a);

      const grad = ctx.createLinearGradient(0, 0, pLen, 0);
      if (isInner) {
        grad.addColorStop(0, f.colorB);
        grad.addColorStop(0.65, "#fff8fa");
        grad.addColorStop(1, "#ffffff");
      } else {
        grad.addColorStop(0, f.colorA);
        grad.addColorStop(0.72, f.colorB);
        grad.addColorStop(1, "#fff6f8");
      }

      ctx.beginPath();
      ctx.moveTo(4 * scale, 0);
      ctx.bezierCurveTo(pLen * 0.34, -pWid, pLen * 0.9, -pWid * 0.72, pLen, -pWid * 0.12);
      ctx.quadraticCurveTo(pLen * 0.95, 0, pLen, pWid * 0.12);
      ctx.bezierCurveTo(pLen * 0.9, pWid * 0.72, pLen * 0.34, pWid, 4 * scale, 0);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = isInner ? "rgba(210, 140, 160, 0.16)" : "rgba(185, 110, 135, 0.2)";
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Delicate twin veins
      ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(8 * scale, -1 * scale);
      ctx.quadraticCurveTo(pLen * 0.45, -2.5 * scale, pLen * 0.74, -1 * scale);
      ctx.moveTo(8 * scale, 1 * scale);
      ctx.quadraticCurveTo(pLen * 0.45, 2.5 * scale, pLen * 0.74, 1 * scale);
      ctx.stroke();

      ctx.restore();
    }
  };

  // Back outer ring + offset inner ring for lush depth
  drawPetalRing(f.petals, 1.0, 1.0, f.index * 0.2, false);
  drawPetalRing(f.petals, 0.8, 0.78, f.index * 0.2 + Math.PI / f.petals, true);

  // Flower center with warm amber collar
  const centerR = 12 * scale;
  ctx.beginPath();
  ctx.arc(0, 0, centerR * 1.15, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(196, 120, 32, 0.35)";
  ctx.fill();

  const cGrad = ctx.createRadialGradient(-2.5 * scale, -2.5 * scale, 1, 0, 0, centerR);
  cGrad.addColorStop(0, "#fff0a8");
  cGrad.addColorStop(0.6, f.center);
  cGrad.addColorStop(1, "#bc7316");

  ctx.beginPath();
  ctx.arc(0, 0, centerR, 0, Math.PI * 2);
  ctx.fillStyle = cGrad;
  ctx.fill();

  // Fibonacci spiral pollen dots
  for (let d = 0; d < 15; d++) {
    const da = d * 2.39996;
    const dr = Math.sqrt(d / 15) * centerR * 0.74;
    ctx.beginPath();
    ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, (d % 2 === 0 ? 1.15 : 0.85) * scale, 0, Math.PI * 2);
    ctx.fillStyle = d < 5 ? "rgba(255, 248, 210, 0.65)" : "rgba(120, 65, 10, 0.4)";
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

function drawBouquetRibbon(baseX, baseY, colorMain = "#d96b85", colorDark = "#b34963") {
  ctx.save();
  ctx.translate(baseX, baseY - 4);

  // Subtle translucent vellum/linen bouquet wrap cone behind stems
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-42, -32);
  ctx.quadraticCurveTo(0, -18, 42, -32);
  ctx.lineTo(14, 38);
  ctx.quadraticCurveTo(0, 44, -14, 38);
  ctx.closePath();
  ctx.fillStyle = isNight ? "rgba(255, 238, 244, 0.08)" : "rgba(255, 250, 246, 0.55)";
  ctx.strokeStyle = isNight ? "rgba(255, 220, 232, 0.16)" : "rgba(205, 165, 175, 0.35)";
  ctx.lineWidth = 1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Flowing silk ribbon tails
  const tailSway = Math.sin(performance.now() * 0.0022) * 5.5;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.quadraticCurveTo(-18, 22, -28 + tailSway, 46);
  ctx.lineTo(-16 + tailSway, 41);
  ctx.quadraticCurveTo(-10, 22, 0, 4);
  ctx.fillStyle = colorDark;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.quadraticCurveTo(18, 24, 28 + tailSway, 48);
  ctx.lineTo(16 + tailSway, 42);
  ctx.quadraticCurveTo(10, 22, 0, 4);
  ctx.fillStyle = colorMain;
  ctx.fill();

  // Bow loops with inner fold shadows
  ctx.beginPath();
  ctx.ellipse(-13, -1, 13, 6.5, -0.28, 0, Math.PI * 2);
  ctx.ellipse(13, -1, 13, 6.5, 0.28, 0, Math.PI * 2);
  ctx.fillStyle = colorMain;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(-12, 0, 7, 2.5, -0.28, 0, Math.PI * 2);
  ctx.ellipse(12, 0, 7, 2.5, 0.28, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(90, 20, 40, 0.22)";
  ctx.fill();

  // Center wrap knot with highlight
  ctx.beginPath();
  ctx.roundRect(-9, -6, 18, 11, 5);
  ctx.fillStyle = colorDark;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-6, -4, 12, 3, 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
  ctx.fill();

  ctx.restore();
}

/* =========================================================
   ACT 3: HIGH-DETAIL TULIP BOUQUET
   ========================================================= */
function initTulips() {
  const palettes = [
    { outer: "#d64d6d", mid: "#ee7490", inner: "#ffadc0", rim: "#ffe3ea", throat: "#5a1a2e" },
    { outer: "#e8788e", mid: "#f79eb0", inner: "#ffd0da", rim: "#fff0f4", throat: "#6e2238" },
    { outer: "#c63d61", mid: "#e05a7d", inner: "#f594ad", rim: "#ffd8e2", throat: "#4b1224" },
    { outer: "#e39aa8", mid: "#f5bcc7", inner: "#ffe3e8", rim: "#ffffff", throat: "#7d3548" },
    { outer: "#df5f78", mid: "#f2849b", inner: "#ffc0cd", rim: "#ffeaef", throat: "#5d1c2e" },
    { outer: "#ec9c8c", mid: "#f8bdb1", inner: "#ffe0d9", rim: "#fff5f2", throat: "#7c322b" },
    { outer: "#cf4c73", mid: "#e97194", inner: "#f9b4c8", rim: "#ffe6ee", throat: "#54162c" },
  ];

  const specs = [
    { rx: -0.29, ry: -0.25, tilt: -0.34, scale: 0.92, delay: 0.08, p: palettes[0] },
    { rx: -0.18, ry: -0.35, tilt: -0.2, scale: 1.0, delay: 0.16, p: palettes[1] },
    { rx: -0.07, ry: -0.41, tilt: -0.08, scale: 1.06, delay: 0.24, p: palettes[5] },
    { rx: 0.02, ry: -0.32, tilt: 0.03, scale: 1.1, delay: 0.32, p: palettes[2] },
    { rx: 0.12, ry: -0.39, tilt: 0.13, scale: 1.02, delay: 0.4, p: palettes[3] },
    { rx: 0.22, ry: -0.31, tilt: 0.24, scale: 0.96, delay: 0.48, p: palettes[4] },
    { rx: 0.3, ry: -0.22, tilt: 0.35, scale: 0.9, delay: 0.56, p: palettes[6] },
  ];

  tulips = specs.map((s, i) => ({
    index: i,
    ...s,
    sway: 0,
    swayVel: 0,
    pulse: 0,
    pulseVel: 0,
    openness: 0,
    openTarget: 0,
    headX: 0,
    headY: 0,
    hitRadius: 50,
  }));
}

function drawTulip(tulip, tSec, elapsed) {
  const { baseX, baseY, spread, reach } = getBouquetBase();

  const growT = Math.max(0, Math.min(1, (elapsed - tulip.delay) / 0.85));
  const growEase = 1 - Math.pow(1 - growT, 3);
  const bloomT = Math.max(0, Math.min(1, (elapsed - (tulip.delay + 0.3)) / 0.85));
  const bloomEase = 1 - Math.pow(1 - bloomT, 3);

  const idleSway = Math.sin(tSec * 1.2 + tulip.index * 0.9) * 0.028;
  const angleOffset = tulip.sway + idleSway;

  const targetX = baseX + tulip.rx * spread;
  const targetY = baseY + tulip.ry * reach;

  const dx = targetX - baseX;
  const dy = targetY - baseY;
  const len = Math.hypot(dx, dy);
  const baseAngle = Math.atan2(dy, dx);
  const w = wiltProgress;
  const curLen = len * growEase * (1 - w * 0.14);
  const droopAngle = (tulip.rx >= 0 ? 1 : -1) * w * 0.42 + w * 0.16;
  const curAngle = baseAngle + angleOffset * (1 - w * 0.5) + droopAngle;

  const headX = baseX + Math.cos(curAngle) * curLen;
  const headY = baseY + Math.sin(curAngle) * curLen + w * 38;
  tulip.headX = headX;
  tulip.headY = headY;

  const ctrlX = baseX + Math.cos(baseAngle + angleOffset * 0.4) * (curLen * 0.55) + tulip.rx * 22;
  const ctrlY = baseY + Math.sin(baseAngle + angleOffset * 0.4) * (curLen * 0.55) - w * 24;

  ctx.save();

  // Stem (shifts from fresh green to dried olive-sepia as it wilts)
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, headX, headY);
  const stemGrad = ctx.createLinearGradient(baseX, baseY, headX, headY);
  stemGrad.addColorStop(0, lerpHex(isNight ? "#3f6e49" : "#4b7b52", "#7a6845", w));
  stemGrad.addColorStop(1, lerpHex(isNight ? "#6aa872" : "#72ad74", "#968356", w));
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 5.4;
  ctx.lineCap = "round";
  ctx.stroke();

  // Two broad arching tulip leaves (evaluated on the quadratic Bezier curve)
  if (growEase > 0.3) {
    const lScale = Math.min(1, (growEase - 0.3) / 0.5);
    const drawTulipLeaf = (tLeaf, side, sizeMul, angleSpread) => {
      const inv = 1 - tLeaf;
      const lx = inv * inv * baseX + 2 * inv * tLeaf * ctrlX + tLeaf * tLeaf * headX;
      const ly = inv * inv * baseY + 2 * inv * tLeaf * ctrlY + tLeaf * tLeaf * headY;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(curAngle + Math.PI / 2 + side * (angleSpread + w * 0.45));
      ctx.scale(lScale * sizeMul * (1 - w * 0.12), lScale * sizeMul * (1 - w * 0.16));

      // Leaf underside shadow fold
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * 24, -36, side * 36, -88, side * 12, -124);
      ctx.bezierCurveTo(side * 2, -82, side * -4, -36, 0, 0);

      const leafGrad = ctx.createLinearGradient(0, 0, side * 14, -124);
      leafGrad.addColorStop(0, lerpHex(isNight ? "#2f5337" : "#3a6541", "#705d3b", w));
      leafGrad.addColorStop(0.55, lerpHex(isNight ? "#4b8054" : "#5e9661", "#8f7a4e", w));
      leafGrad.addColorStop(1, lerpHex(isNight ? "#73b07c" : "#8bc389", "#ad9562", w));
      ctx.fillStyle = leafGrad;
      ctx.fill();

      // Sunlit outer edge highlight
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(side * 14, -60, side * 11, -114);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.restore();
    };

    const mainSide = tulip.index % 2 === 0 ? -1 : 1;
    drawTulipLeaf(0.32, mainSide, 1.0, 0.24);
    drawTulipLeaf(0.54, -mainSide, 0.72, 0.32);

    // Delicate baby's-breath filler sprigs on alternating stems
    if (tulip.index % 2 === 1 && bloomEase > 0.2) {
      const tSprig = 0.68;
      const inv = 1 - tSprig;
      const sx = inv * inv * baseX + 2 * inv * tSprig * ctrlX + tSprig * tSprig * headX;
      const sy = inv * inv * baseY + 2 * inv * tSprig * ctrlY + tSprig * tSprig * headY;
      const sSide = tulip.index < 3 ? -1 : 1;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(curAngle + Math.PI / 2 + sSide * 0.45);
      ctx.scale(bloomEase, bloomEase);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sSide * 10, -24, sSide * 22, -46);
      ctx.moveTo(sSide * 9, -20);
      ctx.quadraticCurveTo(sSide * 22, -26, sSide * 30, -34);
      ctx.strokeStyle = isNight ? "rgba(130, 180, 138, 0.65)" : "rgba(104, 152, 108, 0.7)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      [
        [sSide * 22, -46, 3.2],
        [sSide * 30, -34, 2.8],
        [sSide * 15, -36, 2.5],
        [sSide * 25, -40, 2.2],
      ].forEach(([bx, by, br]) => {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = isNight ? "rgba(255, 244, 248, 0.85)" : "#fffaf8";
        ctx.fill();
        ctx.strokeStyle = "rgba(220, 180, 192, 0.45)";
        ctx.lineWidth = 0.6;
        ctx.stroke();
      });

      ctx.restore();
    }
  }

  if (bloomEase <= 0.02) {
    ctx.restore();
    return;
  }

  // Tulip cup head
  const responsiveScale = Math.min(width, 430) / 390;
  const s = tulip.scale * (0.32 + 0.68 * bloomEase) * (1 + tulip.pulse * 0.12) * (1 - w * 0.22) * responsiveScale;
  const open = tulip.openness * 0.24 - w * 0.14;
  const pal = {
    outer: lerpHex(tulip.p.outer, "#8b6d6e", w),
    mid: lerpHex(tulip.p.mid, "#ad8c8b", w),
    inner: lerpHex(tulip.p.inner, "#c9aba6", w),
    rim: lerpHex(tulip.p.rim, "#dfd0c8", w),
    throat: lerpHex(tulip.p.throat, "#46312e", w),
  };

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(tulip.tilt * 0.55 + angleOffset * 0.85 + (tulip.rx >= 0 ? 1 : -1) * w * 0.85);
  ctx.scale(s, s);

  // Soft 3D drop shadow behind tulip cup
  ctx.save();
  ctx.shadowColor = isNight ? "rgba(0, 0, 0, 0.45)" : "rgba(95, 35, 55, 0.18)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.ellipse(0, -30, 22, 30, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.01)";
  ctx.fill();
  ctx.restore();

  // Night glow aura
  if (isNight) {
    const glow = ctx.createRadialGradient(0, -28, 6, 0, -28, 72);
    glow.addColorStop(0, "rgba(255, 165, 195, 0.42)");
    glow.addColorStop(1, "rgba(255, 165, 195, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -28, 72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth stem-to-receptacle flare (matches real tulip_sky.jpg, no bulbous oval)
  ctx.beginPath();
  ctx.moveTo(-2.8, 4);
  ctx.quadraticCurveTo(0, -1, 2.8, 4);
  ctx.lineTo(4.5, -2);
  ctx.lineTo(-4.5, -2);
  ctx.closePath();
  ctx.fillStyle = lerpHex("#659268", "#80734d", w);
  ctx.fill();

  // Inner dark velvety throat + subtle golden stamen hints
  ctx.beginPath();
  ctx.moveTo(-13, -16);
  ctx.quadraticCurveTo(0, -54, 13, -16);
  ctx.quadraticCurveTo(0, -4, -13, -16);
  ctx.fillStyle = pal.throat;
  ctx.fill();

  [-3.5, 0, 3.5].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx * 0.5, -18);
    ctx.lineTo(sx, -34);
    ctx.strokeStyle = "rgba(255, 220, 140, 0.45)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, -35, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 226, 145, 0.72)";
    ctx.fill();
  });

  // Back-center peeking petal (broadly rounded obovate dome)
  ctx.beginPath();
  ctx.moveTo(-12, -28);
  ctx.bezierCurveTo(-13, -54 - open * 10, -6, -64 - open * 12, 0, -64 - open * 12);
  ctx.bezierCurveTo(6, -64 - open * 12, 13, -54 - open * 10, 12, -28);
  ctx.closePath();
  ctx.fillStyle = pal.inner;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 0.75;
  ctx.stroke();

  // Left outer cup petal (rounded obovate tulip silhouette)
  ctx.save();
  ctx.rotate(-0.16 - open);
  const leftGrad = ctx.createLinearGradient(-28, -60, 4, 0);
  leftGrad.addColorStop(0, pal.rim);
  leftGrad.addColorStop(0.34, pal.mid);
  leftGrad.addColorStop(0.88, pal.outer);
  leftGrad.addColorStop(1, lerpHex("#9aa878", "#80734d", w));
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.bezierCurveTo(-24, -4, -33, -36, -18, -56);
  ctx.bezierCurveTo(-11, -63, -2, -55, 2, -28);
  ctx.quadraticCurveTo(3, -10, 0, 1);
  ctx.fillStyle = leftGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 0.75;
  ctx.stroke();
  ctx.restore();

  // Right outer cup petal (rounded obovate tulip silhouette)
  ctx.save();
  ctx.rotate(0.16 + open);
  const rightGrad = ctx.createLinearGradient(28, -60, -4, 0);
  rightGrad.addColorStop(0, pal.rim);
  rightGrad.addColorStop(0.34, pal.mid);
  rightGrad.addColorStop(0.88, pal.outer);
  rightGrad.addColorStop(1, lerpHex("#9aa878", "#80734d", w));
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.bezierCurveTo(24, -4, 33, -36, 18, -56);
  ctx.bezierCurveTo(11, -63, 2, -55, -2, -28);
  ctx.quadraticCurveTo(-3, -10, 0, 1);
  ctx.fillStyle = rightGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 0.75;
  ctx.stroke();
  ctx.restore();

  // Front center overlapping petal (broadly rounded obovate hero petal)
  const centerGrad = ctx.createLinearGradient(-10, -60, 8, 2);
  centerGrad.addColorStop(0, pal.rim);
  centerGrad.addColorStop(0.28, pal.inner);
  centerGrad.addColorStop(0.7, pal.mid);
  centerGrad.addColorStop(0.94, pal.outer);
  centerGrad.addColorStop(1, lerpHex("#9aa878", "#80734d", w));

  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.bezierCurveTo(-20, -2, -27, -36, -12, -54);
  ctx.bezierCurveTo(-5, -60, 5, -60, 12, -54);
  ctx.bezierCurveTo(27, -36, 20, -2, 0, 2);
  ctx.fillStyle = centerGrad;
  ctx.fill();

  // Soft rim highlight on hero petal
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = 1.05;
  ctx.stroke();

  // Delicate botanical petal micro-veins
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 0.7;
  [-7, -3, 0, 3, 7].forEach((vx) => {
    ctx.beginPath();
    ctx.moveTo(vx * 0.35, -4);
    ctx.quadraticCurveTo(vx * 1.45, -26, vx * 0.85, -50);
    ctx.stroke();
  });

  // Glossy dew drop on alternating tulips
  if (tulip.index % 2 === 0) {
    const dxDew = tulip.index === 2 ? -6 : 7;
    const dyDew = -28;
    ctx.beginPath();
    ctx.arc(dxDew, dyDew + 0.8, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(80, 20, 40, 0.16)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(dxDew, dyDew, 2.0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(dxDew - 0.6, dyDew - 0.6, 0.75, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

/* =========================================================
   PARTICLES & FIREFLIES
   ========================================================= */
function spawnBurst(x, y, colors, count = 16, petalMode = false) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 0.9 + Math.random() * 2.8;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 1.2,
      size: petalMode ? 4 + Math.random() * 4.5 : 2 + Math.random() * 2.8,
      life: 1,
      decay: 0.012 + Math.random() * 0.012,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.12,
      isPetal: petalMode && i % 2 === 0,
    });
  }
}

function spawnBreezePetals() {
  const colors = ["#f8b4c4", "#ffd5df", "#ee7b96", "#ffe9ee"];
  for (let i = 0; i < 18; i++) {
    particles.push({
      x: Math.random() * width * 0.4,
      y: height * 0.15 + Math.random() * height * 0.45,
      vx: 1.8 + Math.random() * 2.4,
      vy: -0.4 + Math.random() * 1.1,
      size: 5 + Math.random() * 4,
      life: 1,
      decay: 0.006 + Math.random() * 0.005,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.08,
      isPetal: true,
    });
  }
}

function initFireflies() {
  fireflies = Array.from({ length: 24 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height * 0.85,
    r: 1.4 + Math.random() * 2.2,
    phase: Math.random() * Math.PI * 2,
    speed: 0.4 + Math.random() * 0.8,
    driftX: (Math.random() - 0.5) * 0.25,
    driftY: (Math.random() - 0.5) * 0.22,
  }));
}

function updateAndDrawParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.isPetal ? 0.025 : 0.04;
    p.vx *= 0.99;
    p.rot += p.rotSpeed;
    p.life -= p.decay;

    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;

    if (p.isPetal) {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function updateAndDrawFireflies(tSec) {
  if (currentAct !== 3 && !isNight) return;
  const baseAlpha = isNight ? 0.85 : 0.25;

  fireflies.forEach((f) => {
    f.x += f.driftX + Math.sin(tSec * 0.7 + f.phase) * 0.18;
    f.y += f.driftY + Math.cos(tSec * 0.6 + f.phase) * 0.14;
    if (f.x < -10) f.x = width + 10;
    if (f.x > width + 10) f.x = -10;
    if (f.y < -10) f.y = height * 0.85;
    if (f.y > height * 0.85) f.y = -10;

    const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(tSec * 2.1 * f.speed + f.phase));
    ctx.save();
    ctx.globalAlpha = baseAlpha * twinkle;
    ctx.fillStyle = isNight ? "#ffe49e" : "#f5c87a";
    ctx.shadowColor = "#ffd97d";
    ctx.shadowBlur = isNight ? 10 : 4;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

/* =========================================================
   PHYSICS & ANIMATION LOOP
   ========================================================= */
function stepPhysics(list) {
  list.forEach((item) => {
    const springK = 0.085;
    const damping = 0.88;
    item.swayVel += -item.sway * springK;
    item.swayVel *= damping;
    item.sway += item.swayVel;

    item.pulseVel += -item.pulse * 0.18;
    item.pulseVel *= 0.82;
    item.pulse += item.pulseVel;

    if (typeof item.openness === "number") {
      item.openness += (item.openTarget - item.openness) * 0.08;
    }
  });
}

function animate(now) {
  const tSec = now * 0.001;
  const elapsed = (now - actStartTime) * 0.001;

  ctx.clearRect(0, 0, width, height);

  if (currentAct === 1) {
    stepPhysics(normalFlowers);
    const { baseX, baseY } = getBouquetBase();
    normalFlowers.forEach((f) => drawNormalFlower(f, tSec, elapsed));
    if (elapsed > 0.35) {
      drawBouquetRibbon(baseX, baseY, "#e28aa0", "#c2657d");
    }
  } else if (currentAct === 3) {
    if (wiltStarted && wiltProgress < 1) {
      wiltProgress = Math.min(1, wiltProgress + 0.0042);
      if (Math.random() < 0.12) {
        const tRand = tulips[Math.floor(Math.random() * tulips.length)];
        if (tRand) {
          particles.push({
            x: tRand.headX + (Math.random() - 0.5) * 20,
            y: tRand.headY - 12,
            vx: (Math.random() - 0.5) * 0.8,
            vy: 0.7 + Math.random() * 0.9,
            size: 4 + Math.random() * 3,
            life: 1,
            decay: 0.011,
            color: "#b9928e",
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 0.08,
            isPetal: true,
          });
        }
      }
      if (wiltProgress >= 0.85 && !wiltUIShown) {
        showPlantMorePrompt();
      }
    }

    stepPhysics(tulips);
    updateAndDrawFireflies(tSec);
    const { baseX, baseY } = getBouquetBase();
    // Draw back tulips first, center tulip last for natural overlap
    const drawOrder = [0, 6, 1, 5, 2, 4, 3];
    drawOrder.forEach((idx) => {
      if (tulips[idx]) drawTulip(tulips[idx], tSec, elapsed);
    });
    if (elapsed > 0.35) {
      drawBouquetRibbon(baseX, baseY, "#d95d7a", "#ab3855");
    }
  }

  updateAndDrawParticles();
  requestAnimationFrame(animate);
}

/* =========================================================
   CANVAS TOUCH / POINTER INTERACTIONS
   ========================================================= */
function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function applyBreezeImpulse(impulse, originX = width * 0.5) {
  const list = currentAct === 1 ? normalFlowers : tulips;
  list.forEach((item) => {
    const distFactor = Math.max(0.45, 1 - Math.abs(item.headX - originX) / (width * 0.8));
    item.swayVel += impulse * distFactor;
  });
}

function handleTapAt(x, y) {
  unlockAudio();

  if (currentAct === 1) {
    // Find closest flower within hitRadius
    let best = null;
    let bestDist = Infinity;
    normalFlowers.forEach((f) => {
      const d = Math.hypot(x - f.headX, y - f.headY);
      if (d < f.hitRadius && d < bestDist) {
        best = f;
        bestDist = d;
      }
    });

    if (best) {
      best.pulseVel += 0.28;
      best.swayVel += (Math.random() - 0.5) * 0.08;
      best.bloomExtra = 1;
      playChime(best.index);
      spawnBurst(best.headX, best.headY, ["#ffd97d", best.colorA, "#ffffff"], 18, false);

      if (!best.awakened) {
        best.awakened = true;
        progressDots[best.index].classList.add("active");
        checkAct1Complete();
      }
    }
  } else if (currentAct === 3) {
    let best = null;
    let bestDist = Infinity;
    tulips.forEach((t) => {
      const d = Math.hypot(x - t.headX, y - (t.headY - 26));
      if (d < t.hitRadius && d < bestDist) {
        best = t;
        bestDist = d;
      }
    });

    if (best) {
      best.pulseVel += 0.3;
      best.swayVel += (Math.random() - 0.5) * 0.1;
      best.openTarget = best.openTarget > 0.5 ? 0.25 : 1.0;
      playChime(best.index);
      spawnBurst(best.headX, best.headY - 24, [best.p.mid, best.p.rim, "#ffe49e"], 16, true);
    }
  }
}

canvas.addEventListener("pointerdown", (e) => {
  const { x, y } = getCanvasCoords(e);
  pointer.active = true;
  pointer.x = x;
  pointer.y = y;
  pointer.lastX = x;
  pointer.movedDist = 0;
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointer.active) return;
  const { x, y } = getCanvasCoords(e);
  const dx = x - pointer.lastX;
  pointer.movedDist += Math.hypot(dx, y - pointer.y);
  pointer.lastX = x;
  pointer.x = x;
  pointer.y = y;

  if (Math.abs(dx) > 1) {
    applyBreezeImpulse(Math.max(-0.045, Math.min(0.045, dx * 0.0014)), x);
  }
});

canvas.addEventListener("pointerup", (e) => {
  if (!pointer.active) return;
  const { x, y } = getCanvasCoords(e);
  if (pointer.movedDist < 14) {
    handleTapAt(x, y);
  }
  pointer.active = false;
});

canvas.addEventListener("pointercancel", () => {
  pointer.active = false;
});

/* =========================================================
   ACT TRANSITIONS
   ========================================================= */
function checkAct1Complete() {
  if (act1TransitionScheduled) return;
  if (normalFlowers.every((f) => f.awakened)) {
    act1TransitionScheduled = true;
    playChord();
    setTimeout(() => {
      goToAct2();
    }, 1150);
  }
}

function goToAct2() {
  currentAct = 2;
  act1UI.classList.add("hidden");
  act2UI.classList.remove("hidden");
  resetHoldProgress();
}

function showPlantMorePrompt() {
  wiltUIShown = true;
  tulipEyebrowEl.textContent = "Even bouquets fade…";
  tulipHeadlineEl.textContent = "plant more";
  tulipSubhintEl.textContent = "Grow fresh tulips from seeds & inspect every petal in 3D";
  plantModeBtnEl.classList.add("accent");
  plantModeBtnEl.querySelector("span").textContent = "Plant More";
  noteBtn.classList.remove("accent");
}

function scheduleWilt() {
  if (wiltTimer) clearTimeout(wiltTimer);
  wiltTimer = setTimeout(() => {
    if (currentAct !== 3) return;
    if (!noteModal.classList.contains("hidden")) {
      // Wait until she closes the note before wilting
      scheduleWilt();
      return;
    }
    wiltStarted = true;
  }, 5500);
}

function goToAct3() {
  currentAct = 3;
  actStartTime = performance.now();
  wiltStarted = false;
  wiltProgress = 0;
  wiltUIShown = false;

  tulipEyebrowEl.textContent = CONFIG.act3Eyebrow;
  tulipHeadlineEl.textContent = CONFIG.act3Headline;
  tulipSubhintEl.textContent = "Tap any tulip or swipe for a breeze";
  plantModeBtnEl.classList.remove("accent");
  plantModeBtnEl.querySelector("span").textContent = "Plant Seeds";
  noteBtn.classList.add("accent");

  act2UI.classList.add("hidden");
  act3UI.classList.remove("hidden");
  replayBtn.classList.remove("hidden");

  tulips.forEach((t) => {
    t.sway = 0;
    t.swayVel = 0;
    t.pulse = 0;
    t.pulseVel = 0;
    t.openness = 0;
    t.openTarget = 0.2;
  });

  playChord();
  spawnBreezePetals();
  scheduleWilt();
}

/* =========================================================
   ACT 2: PRESS & HOLD (OR TAP) INTERACTION
   ========================================================= */
let holdProgress = 0;
let holding = false;
let holdRaf = null;
let lastHoldTick = 0;
const RING_CIRC = 326.73;

function updateHoldRing() {
  const offset = RING_CIRC * (1 - holdProgress);
  holdRing.style.strokeDashoffset = String(offset);
}

function resetHoldProgress() {
  holdProgress = 0;
  holding = false;
  holdBtn.classList.remove("pressing");
  holdHint.textContent = "Press & hold to remind me";
  updateHoldRing();
}

function tickHold(now) {
  if (!holding || currentAct !== 2) return;
  const dt = (now - lastHoldTick) / 1000;
  lastHoldTick = now;
  holdProgress = Math.min(1, holdProgress + dt / 1.15);
  updateHoldRing();

  if (holdProgress >= 1) {
    holding = false;
    holdBtn.classList.remove("pressing");
    goToAct3();
    return;
  }
  holdRaf = requestAnimationFrame(tickHold);
}

holdBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  unlockAudio();
  holding = true;
  holdBtn.classList.add("pressing");
  holdHint.textContent = "Keep holding…";
  lastHoldTick = performance.now();
  playChime(3, 0.5, 0.05);
  holdRaf = requestAnimationFrame(tickHold);
});

function stopHold() {
  if (!holding) return;
  holding = false;
  holdBtn.classList.remove("pressing");
  if (holdRaf) cancelAnimationFrame(holdRaf);

  // If she tapped quickly instead of holding, bump progress so she never gets stuck
  if (holdProgress > 0 && holdProgress < 0.28 && currentAct === 2) {
    holdProgress = Math.min(1, holdProgress + 0.25);
    updateHoldRing();
    holdHint.textContent = "Keep holding (or tap again)";
    if (holdProgress >= 1) {
      goToAct3();
    }
  }
}

holdBtn.addEventListener("pointerup", stopHold);
holdBtn.addEventListener("pointercancel", stopHold);
holdBtn.addEventListener("pointerleave", stopHold);

/* =========================================================
   ACT 3 CONTROLS & NOTE MODAL
   ========================================================= */
breezeBtn.addEventListener("click", () => {
  unlockAudio();
  playChime(4, 0.7, 0.06);
  tulips.forEach((t, idx) => {
    setTimeout(() => {
      t.swayVel += 0.075;
      t.pulseVel += 0.1;
    }, idx * 55);
  });
  spawnBreezePetals();
});

themeBtn.addEventListener("click", () => {
  isNight = !isNight;
  appEl.classList.toggle("theme-night", isNight);
  appEl.classList.toggle("theme-day", !isNight);
  themeLabel.textContent = isNight ? "Daylight" : "Night Glow";
  playChime(isNight ? 1 : 5, 0.6, 0.05);
});

noteBtn.addEventListener("click", () => {
  unlockAudio();
  playChime(2, 0.6, 0.05);
  noteModal.classList.remove("hidden");
});

function closeNote() {
  noteModal.classList.add("hidden");
}

noteClose.addEventListener("click", closeNote);
noteBackdrop.addEventListener("click", closeNote);

replayBtn.addEventListener("click", () => {
  if (wiltTimer) clearTimeout(wiltTimer);
  wiltStarted = false;
  wiltProgress = 0;
  wiltUIShown = false;
  currentAct = 1;
  act1TransitionScheduled = false;
  isNight = false;
  appEl.classList.remove("theme-night");
  appEl.classList.add("theme-day");
  themeLabel.textContent = "Night Glow";
  particles = [];

  tulipEyebrowEl.textContent = CONFIG.act3Eyebrow;
  tulipHeadlineEl.textContent = CONFIG.act3Headline;
  tulipSubhintEl.textContent = "Tap any tulip or swipe for a breeze";
  plantModeBtnEl.classList.remove("accent");
  plantModeBtnEl.querySelector("span").textContent = "Plant Seeds";
  noteBtn.classList.add("accent");

  progressDots.forEach((d) => d.classList.remove("active"));
  initNormalFlowers();

  act2UI.classList.add("hidden");
  act3UI.classList.add("hidden");
  act1UI.classList.remove("hidden");
  replayBtn.classList.add("hidden");
  actStartTime = performance.now();
});

/* =========================================================
   BOOT
   ========================================================= */
resizeCanvas();
requestAnimationFrame(animate);
