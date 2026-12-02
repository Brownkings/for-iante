import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/* =========================================================
   TULIP VARIETIES FOR THE INTERACTIVE PLANTER & 3D VIEWER
   ========================================================= */
const VARIETIES = [
  {
    name: "Velvet Rose Tulip",
    desc: "Deep berry-rose base fading to blush silk edges · Drag to spin 360°",
    baseColor: "#8f1d41",
    midColor: "#d94d74",
    tipColor: "#ffd6e2",
    throatColor: "#3b0c1c",
    stemColor: "#487c4e",
  },
  {
    name: "Champagne Blush Tulip",
    desc: "Creamy pearl petals with a warm rose-gold blush · Drag to spin 360°",
    baseColor: "#d88a96",
    midColor: "#f5c7cf",
    tipColor: "#fff8f6",
    throatColor: "#6b3844",
    stemColor: "#528757",
  },
  {
    name: "Coral Sunset Tulip",
    desc: "Warm apricot-coral glow with sunlit honey tips · Drag to spin 360°",
    baseColor: "#c8463e",
    midColor: "#f07c6b",
    tipColor: "#ffe5d6",
    throatColor: "#5c1a16",
    stemColor: "#4d8252",
  },
  {
    name: "Royal Crimson Tulip",
    desc: "Rich burgundy-crimson cup with velvety sheen · Drag to spin 360°",
    baseColor: "#5e112d",
    midColor: "#b82d56",
    tipColor: "#f8a6bf",
    throatColor: "#280612",
    stemColor: "#3f7045",
  },
  {
    name: "Twilight Mauve Tulip",
    desc: "Soft plum-lavender petals kissed with silver pink · Drag to spin 360°",
    baseColor: "#7c376d",
    midColor: "#c976b1",
    tipColor: "#fce6f6",
    throatColor: "#36122f",
    stemColor: "#4c7d55",
  },
];

/* =========================================================
   DOM REFERENCES
   ========================================================= */
const plantModeBtn = document.getElementById("plant-mode-btn");
const overlayEl = document.getElementById("garden3d-overlay");
const backToBouquetBtn = document.getElementById("back-to-bouquet-btn");
const stagePill = document.getElementById("garden3d-stage-pill");

const plantCanvas = document.getElementById("plant-canvas");
const pCtx = plantCanvas.getContext("2d");

const plantInstruction = document.getElementById("plant-instruction");
const seedPacketBtn = document.getElementById("seed-packet-btn");
const waterCanBtn = document.getElementById("water-can-btn");
const waterBtnLabel = document.getElementById("water-btn-label");
const waterMeterFill = document.getElementById("water-meter-fill");

const inspectorEl = document.getElementById("inspector-3d");
const inspectorClose = document.getElementById("inspector-close");
const threeMount = document.getElementById("three-mount");
const inspectorVariety = document.getElementById("inspector-variety");
const inspectorTitle = document.getElementById("inspector-title");
const inspectorDesc = document.getElementById("inspector-desc");
const prevTulipBtn = document.getElementById("prev-tulip-btn");
const nextTulipBtn = document.getElementById("next-tulip-btn");

/* =========================================================
   PLANTER STATE (SEEDS -> WATER -> GROW -> TAP FOR 3D)
   ========================================================= */
let planterActive = false;
let planterStage = "packet"; // "packet" | "seeding" | "water" | "grown"
let pWidth = 0;
let pHeight = 0;
let pDpr = 1;

let watering = false;
let waterLevel = 0; // 0..1
let growthLevel = 0; // 0..1
let seedDropProgress = 0;

let waterDrops = [];
let soilPuffs = [];
let plantedTulips = [];

function initPlantedTulips() {
  const offsets = [-0.32, -0.16, 0.0, 0.16, 0.32];
  const heights = [0.88, 1.0, 1.08, 0.96, 0.86];
  plantedTulips = VARIETIES.map((v, i) => ({
    index: i,
    variety: v,
    rx: offsets[i],
    heightMul: heights[i],
    seedYOffset: -180 - i * 26,
    headX: 0,
    headY: 0,
    swayPhase: i * 1.15,
  }));
}

function resizePlantCanvas() {
  pDpr = Math.min(window.devicePixelRatio || 1, 2.5);
  pWidth = window.innerWidth;
  pHeight = window.innerHeight;
  plantCanvas.width = Math.floor(pWidth * pDpr);
  plantCanvas.height = Math.floor(pHeight * pDpr);
  plantCanvas.style.width = `${pWidth}px`;
  plantCanvas.style.height = `${pHeight}px`;
  pCtx.setTransform(pDpr, 0, 0, pDpr, 0, 0);
}

window.addEventListener("resize", () => {
  if (planterActive) resizePlantCanvas();
  if (threeRenderer && threeCamera && !inspectorEl.classList.contains("hidden")) {
    const w = threeMount.clientWidth || window.innerWidth;
    const h = threeMount.clientHeight || window.innerHeight;
    threeCamera.aspect = w / h;
    threeCamera.updateProjectionMatrix();
    threeRenderer.setSize(w, h);
  }
});

function getSoilGeometry() {
  const bedW = Math.min(pWidth * 0.84, 360);
  const bedX = (pWidth - bedW) * 0.5;
  const bedY = pHeight * 0.58;
  const bedH = 96;
  return { bedX, bedY, bedW, bedH };
}

function drawPlanterScene(now) {
  if (!planterActive) return;
  const t = now * 0.001;
  pCtx.clearRect(0, 0, pWidth, pHeight);

  const { bedX, bedY, bedW } = getSoilGeometry();
  const cx = pWidth * 0.5;
  const isNightMode = document.getElementById("app").classList.contains("theme-night");

  // Elevated 3/4 side-angle perspective parameters
  const rxRim = bedW * 0.5;
  const ryRim = bedW * 0.145; // higher viewpoint -> deeper visible top ellipse
  const rxBase = bedW * 0.35;
  const ryBase = bedW * 0.095;
  const potHeight = 104;
  const baseY = bedY + potHeight;
  const tiltAngle = -0.045; // slight side-angle tilt

  pCtx.save();

  // Soft ground shadow under pot (shifted slightly right for side-angle lighting)
  pCtx.beginPath();
  pCtx.ellipse(cx + 12, baseY + 6, rxBase * 1.12, ryBase * 1.25, tiltAngle, 0, Math.PI * 2);
  pCtx.fillStyle = isNightMode ? "rgba(0, 0, 0, 0.45)" : "rgba(75, 38, 28, 0.16)";
  pCtx.fill();

  // Pot body (tapered cylinder with 3/4 cylindrical shading)
  const bodyGrad = pCtx.createLinearGradient(cx - rxRim, bedY, cx + rxRim, bedY + 20);
  bodyGrad.addColorStop(0.0, "#df8e6c");
  bodyGrad.addColorStop(0.28, "#d47d5c");
  bodyGrad.addColorStop(0.7, "#b65e42");
  bodyGrad.addColorStop(1.0, "#873d27");

  pCtx.beginPath();
  pCtx.moveTo(cx - rxRim * 0.92, bedY + ryRim * 0.45);
  pCtx.lineTo(cx - rxBase, baseY);
  pCtx.ellipse(cx, baseY, rxBase, ryBase, 0, Math.PI, 0, true);
  pCtx.lineTo(cx + rxRim * 0.92, bedY + ryRim * 0.45);
  pCtx.closePath();
  pCtx.fillStyle = bodyGrad;
  pCtx.fill();

  // Subtle rim shadow clipped cleanly to the pot body
  pCtx.save();
  pCtx.clip();
  pCtx.beginPath();
  pCtx.ellipse(cx, bedY + ryRim * 0.45 + 12, rxRim * 0.9, ryRim * 0.8, 0, 0, Math.PI);
  pCtx.strokeStyle = "rgba(70, 24, 14, 0.24)";
  pCtx.lineWidth = 6;
  pCtx.stroke();
  pCtx.restore();

  // Outer terracotta rim collar
  const rimGrad = pCtx.createLinearGradient(cx - rxRim, bedY, cx + rxRim, bedY);
  rimGrad.addColorStop(0.0, "#ea9c7b");
  rimGrad.addColorStop(0.35, "#de8a68");
  rimGrad.addColorStop(0.78, "#bf674a");
  rimGrad.addColorStop(1.0, "#96462f");

  pCtx.beginPath();
  pCtx.ellipse(cx, bedY + 12, rxRim, ryRim, tiltAngle, 0, Math.PI);
  pCtx.lineTo(cx - rxRim, bedY);
  pCtx.ellipse(cx, bedY, rxRim, ryRim, tiltAngle, Math.PI, 0, true);
  pCtx.closePath();
  pCtx.fillStyle = rimGrad;
  pCtx.fill();

  // Top rim ellipse (back + inner wall)
  pCtx.beginPath();
  pCtx.ellipse(cx, bedY, rxRim, ryRim, tiltAngle, 0, Math.PI * 2);
  pCtx.fillStyle = "#e69776";
  pCtx.fill();
  pCtx.strokeStyle = "rgba(255, 224, 208, 0.35)";
  pCtx.lineWidth = 1.2;
  pCtx.stroke();

  // Inner pot cavity (visible from higher viewpoint)
  const rxInner = rxRim * 0.89;
  const ryInner = ryRim * 0.82;
  pCtx.beginPath();
  pCtx.ellipse(cx, bedY + 2, rxInner, ryInner, tiltAngle, 0, Math.PI * 2);
  pCtx.fillStyle = "#7a3b27";
  pCtx.fill();

  // Elliptical soil surface inside the pot (darkens as waterLevel rises)
  const dryR = 114, dryG = 80, dryB = 58;
  const wetR = 62, wetG = 40, wetB = 26;
  const sr = Math.round(dryR + (wetR - dryR) * waterLevel);
  const sg = Math.round(dryG + (wetG - dryG) * waterLevel);
  const sb = Math.round(dryB + (wetB - dryB) * waterLevel);

  const soilY = bedY + 6;
  pCtx.beginPath();
  pCtx.ellipse(cx, soilY, rxInner * 0.96, ryInner * 0.84, tiltAngle, 0, Math.PI * 2);
  pCtx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
  pCtx.fill();

  // Subtle soil texture pebbles
  pCtx.fillStyle = "rgba(45, 25, 16, 0.25)";
  [
    [-0.45, 0.15, 2.2],
    [-0.18, -0.22, 1.8],
    [0.24, 0.2, 2.0],
    [0.48, -0.1, 1.6],
    [0.05, 0.32, 1.9],
  ].forEach(([px, py, pr]) => {
    pCtx.beginPath();
    pCtx.ellipse(cx + px * rxInner, soilY + py * ryInner, pr * 1.4, pr * 0.8, 0, 0, Math.PI * 2);
    pCtx.fill();
  });

  pCtx.restore();

  // Advance seeding animation
  if (planterStage === "seeding") {
    seedDropProgress = Math.min(1, seedDropProgress + 0.032);
    if (seedDropProgress >= 1) {
      planterStage = "water";
      stagePill.textContent = "Step 2 · Water to Grow";
      plantInstruction.textContent = "Hold (or tap) the watering can — watch them grow!";
      seedPacketBtn.classList.add("hidden");
      waterCanBtn.classList.remove("hidden");
    }
  }

  // Advance watering & growth animation in real time while watering
  if (planterStage === "water") {
    if (watering) {
      waterLevel = Math.min(1, waterLevel + 0.0085);
      spawnWaterDrops(bedX, bedY, bedW);
    }
    if (growthLevel < waterLevel) {
      growthLevel = Math.min(waterLevel, growthLevel + 0.012);
    }
    waterMeterFill.style.width = `${Math.round(waterLevel * 100)}%`;

    if (waterLevel >= 1 && growthLevel >= 0.99) {
      growthLevel = 1;
      planterStage = "grown";
      watering = false;
      waterCanBtn.classList.remove("pressing");
      stagePill.textContent = "Step 3 · Tap Any Tulip for 3D";
      plantInstruction.textContent = "They’re in full bloom! Tap any tulip to inspect it in 3D.";
      waterCanBtn.classList.add("hidden");
    }
  }

  // Draw seeds/bulbs & growing tulips arranged in depth across the elliptical soil bed
  const depthOffsets = [0.15, -0.32, 0.28, -0.25, 0.12];
  const drawIndices = [1, 3, 4, 0, 2]; // back row first, front row last
  drawIndices.forEach((idx) => {
    const pt = plantedTulips[idx];
    if (!pt) return;
    const sx = cx + pt.rx * (bedW * 0.82);
    const sy = soilY + depthOffsets[idx] * (ryInner * 0.65);

    if (planterStage === "seeding" || (planterStage === "water" && growthLevel < 0.12)) {
      const dropEase = planterStage === "seeding" ? 1 - Math.pow(1 - seedDropProgress, 3) : 1;
      const bulbY = sy + pt.seedYOffset * (1 - dropEase);
      drawTulipBulb(sx, bulbY, pt.variety.midColor);
    }

    if (growthLevel > 0.02) {
      drawGrowingPlanterTulip(pt, sx, sy, growthLevel, t, isNightMode);
    }
  });

  // Water drops
  for (let i = waterDrops.length - 1; i >= 0; i--) {
    const d = waterDrops[i];
    d.x += d.vx;
    d.y += d.vy;
    d.vy += 0.35;
    if (d.y >= bedY + 4) {
      soilPuffs.push({ x: d.x, y: bedY + 3, r: 2, life: 1, color: "rgba(118, 198, 240, 0.7)" });
      waterDrops.splice(i, 1);
      continue;
    }
    pCtx.save();
    pCtx.strokeStyle = "rgba(110, 196, 242, 0.85)";
    pCtx.lineWidth = 2.2;
    pCtx.lineCap = "round";
    pCtx.beginPath();
    pCtx.moveTo(d.x, d.y);
    pCtx.lineTo(d.x - d.vx * 1.4, d.y - 9);
    pCtx.stroke();
    pCtx.restore();
  }

  // Splash puffs
  for (let i = soilPuffs.length - 1; i >= 0; i--) {
    const s = soilPuffs[i];
    s.r += 0.7;
    s.life -= 0.06;
    if (s.life <= 0) {
      soilPuffs.splice(i, 1);
      continue;
    }
    pCtx.save();
    pCtx.globalAlpha = s.life;
    pCtx.strokeStyle = s.color;
    pCtx.lineWidth = 1.4;
    pCtx.beginPath();
    pCtx.ellipse(s.x, s.y, s.r * 1.5, s.r * 0.55, 0, 0, Math.PI * 2);
    pCtx.stroke();
    pCtx.restore();
  }

  requestAnimationFrame(drawPlanterScene);
}

function drawTulipBulb(x, y, accent) {
  pCtx.save();
  pCtx.translate(x, y);
  pCtx.beginPath();
  pCtx.moveTo(0, -13);
  pCtx.bezierCurveTo(9, -4, 10, 8, 0, 10);
  pCtx.bezierCurveTo(-10, 8, -9, -4, 0, -13);
  pCtx.fillStyle = "#c99a6b";
  pCtx.fill();
  pCtx.strokeStyle = "#8a5c36";
  pCtx.lineWidth = 1;
  pCtx.stroke();

  // Tiny sprout tip
  pCtx.beginPath();
  pCtx.moveTo(-2, -11);
  pCtx.lineTo(0, -17);
  pCtx.lineTo(2, -11);
  pCtx.fillStyle = accent;
  pCtx.fill();
  pCtx.restore();
}

function drawGrowingPlanterTulip(pt, sx, sy, g, t, isNightMode) {
  const maxH = Math.min(pHeight * 0.35, 240) * pt.heightMul;
  const stemProgress = Math.max(0, Math.min(1, g / 0.72));
  const stemH = maxH * (1 - Math.pow(1 - stemProgress, 2));
  const sway = Math.sin(t * 1.5 + pt.swayPhase) * (4 + 6 * stemProgress);
  const organicLean = pt.rx * 28 * stemProgress;

  const headX = sx + sway + organicLean;
  const headY = sy - stemH;
  pt.headX = headX;
  pt.headY = headY;

  const ctrlX = sx + (sway + organicLean) * 0.35;
  const ctrlY = sy - stemH * 0.52;

  pCtx.save();

  // Subtle soil shadow where stem emerges
  pCtx.beginPath();
  pCtx.ellipse(sx, sy + 1, 5.5, 2.2, 0, 0, Math.PI * 2);
  pCtx.fillStyle = "rgba(30, 16, 10, 0.38)";
  pCtx.fill();

  // Curved gradient stem
  pCtx.beginPath();
  pCtx.moveTo(sx, sy);
  pCtx.quadraticCurveTo(ctrlX, ctrlY, headX, headY);
  const stemGrad = pCtx.createLinearGradient(sx, sy, headX, headY);
  stemGrad.addColorStop(0, "#3a6640");
  stemGrad.addColorStop(1, "#6ea870");
  pCtx.strokeStyle = stemGrad;
  pCtx.lineWidth = 4.8;
  pCtx.lineCap = "round";
  pCtx.stroke();

  // Broad arching shaded tulip leaves (g > 0.25)
  if (g > 0.25) {
    const leafT = Math.min(1, (g - 0.25) / 0.45);
    const drawPotLeaf = (tLeaf, side, sizeMul, angleSpread) => {
      const inv = 1 - tLeaf;
      const lx = inv * inv * sx + 2 * inv * tLeaf * ctrlX + tLeaf * tLeaf * headX;
      const ly = inv * inv * sy + 2 * inv * tLeaf * ctrlY + tLeaf * tLeaf * headY;

      pCtx.save();
      pCtx.translate(lx, ly);
      pCtx.rotate(side * angleSpread * leafT + sway * 0.008);
      pCtx.scale(leafT * sizeMul, leafT * sizeMul);

      pCtx.beginPath();
      pCtx.moveTo(0, 0);
      pCtx.bezierCurveTo(side * 22, -32, side * 32, -80, side * 11, -112);
      pCtx.bezierCurveTo(side * 2, -74, side * -4, -32, 0, 0);

      const lGrad = pCtx.createLinearGradient(0, 0, side * 12, -112);
      lGrad.addColorStop(0, isNightMode ? "#2f5337" : "#3a6541");
      lGrad.addColorStop(0.55, isNightMode ? "#4b8054" : "#5e9661");
      lGrad.addColorStop(1, isNightMode ? "#73b07c" : "#8bc389");
      pCtx.fillStyle = lGrad;
      pCtx.fill();

      // Leaf midrib highlight
      pCtx.beginPath();
      pCtx.moveTo(0, -4);
      pCtx.quadraticCurveTo(side * 12, -55, side * 10, -102);
      pCtx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      pCtx.lineWidth = 1.15;
      pCtx.stroke();

      pCtx.restore();
    };

    const mainSide = pt.index % 2 === 0 ? -1 : 1;
    drawPotLeaf(0.28, mainSide, 1.0, 0.26);
    drawPotLeaf(0.48, -mainSide, 0.74, 0.34);

    // Baby's-breath filler sprigs on alternating stems
    if (pt.index % 2 === 1 && g > 0.55) {
      const sT = Math.min(1, (g - 0.55) / 0.35);
      const tSprig = 0.65;
      const inv = 1 - tSprig;
      const bx = inv * inv * sx + 2 * inv * tSprig * ctrlX + tSprig * tSprig * headX;
      const by = inv * inv * sy + 2 * inv * tSprig * ctrlY + tSprig * tSprig * headY;
      const sSide = pt.index < 2 ? -1 : 1;

      pCtx.save();
      pCtx.translate(bx, by);
      pCtx.rotate(sSide * 0.42);
      pCtx.scale(sT, sT);
      pCtx.beginPath();
      pCtx.moveTo(0, 0);
      pCtx.quadraticCurveTo(sSide * 10, -22, sSide * 20, -42);
      pCtx.moveTo(sSide * 8, -18);
      pCtx.quadraticCurveTo(sSide * 20, -24, sSide * 28, -31);
      pCtx.strokeStyle = isNightMode ? "rgba(130, 180, 138, 0.65)" : "rgba(104, 152, 108, 0.72)";
      pCtx.lineWidth = 1.1;
      pCtx.stroke();

      [
        [sSide * 20, -42, 3.0],
        [sSide * 28, -31, 2.6],
        [sSide * 14, -33, 2.4],
      ].forEach(([fx, fy, fr]) => {
        pCtx.beginPath();
        pCtx.arc(fx, fy, fr, 0, Math.PI * 2);
        pCtx.fillStyle = "#fffaf8";
        pCtx.fill();
        pCtx.strokeStyle = "rgba(220, 180, 192, 0.45)";
        pCtx.lineWidth = 0.6;
        pCtx.stroke();
      });
      pCtx.restore();
    }
  }

  // Bud & High-Detail Blooming Tulip Cup (g > 0.45)
  if (g > 0.45) {
    const bloom = Math.min(1, (g - 0.45) / 0.55);
    const open = Math.max(0, (g - 0.72) / 0.28) * 0.2;
    const scale = (0.42 + 0.62 * bloom) * (Math.min(pWidth, 430) / 390);
    const v = pt.variety;

    pCtx.save();
    pCtx.translate(headX, headY);
    pCtx.rotate(pt.rx * 0.45 + sway * 0.012);
    pCtx.scale(scale, scale);

    // Soft 3D drop shadow behind cup
    pCtx.save();
    pCtx.shadowColor = isNightMode ? "rgba(0, 0, 0, 0.45)" : "rgba(95, 35, 55, 0.18)";
    pCtx.shadowBlur = 12;
    pCtx.shadowOffsetY = 5;
    pCtx.beginPath();
    pCtx.ellipse(0, -28, 20, 28, 0, 0, Math.PI * 2);
    pCtx.fillStyle = "rgba(255,255,255,0.01)";
    pCtx.fill();
    pCtx.restore();

    // Smooth stem-to-cup transition (no bulbous calyx oval)
    pCtx.beginPath();
    pCtx.moveTo(-2.6, 4);
    pCtx.quadraticCurveTo(0, -1, 2.6, 4);
    pCtx.lineTo(4.2, -2);
    pCtx.lineTo(-4.2, -2);
    pCtx.closePath();
    pCtx.fillStyle = "#659268";
    pCtx.fill();

    // Inner velvety throat + golden stamen hints
    pCtx.beginPath();
    pCtx.moveTo(-12, -15);
    pCtx.quadraticCurveTo(0, -52, 12, -15);
    pCtx.quadraticCurveTo(0, -4, -12, -15);
    pCtx.fillStyle = v.throatColor;
    pCtx.fill();

    [-3, 0, 3].forEach((stX) => {
      pCtx.beginPath();
      pCtx.moveTo(stX * 0.5, -17);
      pCtx.lineTo(stX, -32);
      pCtx.strokeStyle = "rgba(255, 220, 140, 0.45)";
      pCtx.lineWidth = 1.0;
      pCtx.stroke();
      pCtx.beginPath();
      pCtx.arc(stX, -33, 1.4, 0, Math.PI * 2);
      pCtx.fillStyle = "rgba(255, 226, 145, 0.72)";
      pCtx.fill();
    });

    // Back-center peeking petal (rounded obovate dome)
    pCtx.beginPath();
    pCtx.moveTo(-11, -26);
    pCtx.bezierCurveTo(-12, -52 - open * 8, -5, -61 - open * 10, 0, -61 - open * 10);
    pCtx.bezierCurveTo(5, -61 - open * 10, 12, -52 - open * 8, 11, -26);
    pCtx.closePath();
    pCtx.fillStyle = v.tipColor;
    pCtx.fill();
    pCtx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    pCtx.lineWidth = 0.75;
    pCtx.stroke();

    // Outer left & right petals (rounded obovate tulip silhouette)
    [-1, 1].forEach((side) => {
      pCtx.save();
      pCtx.rotate(side * (0.15 + open));
      const grad = pCtx.createLinearGradient(side * 24, -56, 0, 0);
      grad.addColorStop(0, v.tipColor);
      grad.addColorStop(0.36, v.midColor);
      grad.addColorStop(0.9, v.baseColor);
      grad.addColorStop(1, "#9aa878");
      pCtx.beginPath();
      pCtx.moveTo(0, 1);
      pCtx.bezierCurveTo(side * 22, -4, side * 30, -34, side * 16, -53);
      pCtx.bezierCurveTo(side * 10, -60, side * 2, -52, side * -2, -26);
      pCtx.quadraticCurveTo(side * -3, -10, 0, 1);
      pCtx.fillStyle = grad;
      pCtx.fill();
      pCtx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      pCtx.lineWidth = 0.75;
      pCtx.stroke();
      pCtx.restore();
    });

    // Front center hero petal (broadly rounded obovate silhouette)
    const cGrad = pCtx.createLinearGradient(-8, -58, 6, 2);
    cGrad.addColorStop(0, v.tipColor);
    cGrad.addColorStop(0.32, v.midColor);
    cGrad.addColorStop(0.92, v.baseColor);
    cGrad.addColorStop(1, "#9aa878");
    pCtx.beginPath();
    pCtx.moveTo(0, 2);
    pCtx.bezierCurveTo(-18, -2, -25, -34, -11, -51);
    pCtx.bezierCurveTo(-4, -57, 4, -57, 11, -51);
    pCtx.bezierCurveTo(25, -34, 18, -2, 0, 2);
    pCtx.fillStyle = cGrad;
    pCtx.fill();
    pCtx.strokeStyle = "rgba(255, 255, 255, 0.42)";
    pCtx.lineWidth = 1.0;
    pCtx.stroke();

    // Delicate botanical micro-veins
    pCtx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    pCtx.lineWidth = 0.7;
    [-6, -2.5, 0, 2.5, 6].forEach((vx) => {
      pCtx.beginPath();
      pCtx.moveTo(vx * 0.35, -4);
      pCtx.quadraticCurveTo(vx * 1.4, -24, vx * 0.8, -46);
      pCtx.stroke();
    });

    // Glossy dew drop
    if (pt.index % 2 === 0) {
      const dxDew = pt.index === 2 ? -5 : 6;
      const dyDew = -26;
      pCtx.beginPath();
      pCtx.arc(dxDew, dyDew + 0.7, 2.0, 0, Math.PI * 2);
      pCtx.fillStyle = "rgba(80, 20, 40, 0.16)";
      pCtx.fill();
      pCtx.beginPath();
      pCtx.arc(dxDew, dyDew, 1.85, 0, Math.PI * 2);
      pCtx.fillStyle = "rgba(255, 255, 255, 0.58)";
      pCtx.fill();
      pCtx.beginPath();
      pCtx.arc(dxDew - 0.5, dyDew - 0.5, 0.7, 0, Math.PI * 2);
      pCtx.fillStyle = "#ffffff";
      pCtx.fill();
    }

    pCtx.restore();
  }

  pCtx.restore();
}

function spawnWaterDrops(bedX, bedY, bedW) {
  for (let i = 0; i < 3; i++) {
    waterDrops.push({
      x: bedX + 20 + Math.random() * (bedW - 40),
      y: bedY - 170 - Math.random() * 50,
      vx: (Math.random() - 0.5) * 0.8,
      vy: 4.5 + Math.random() * 2.5,
    });
  }
}

/* =========================================================
   PLANTER UI EVENTS
   ========================================================= */
plantModeBtn.addEventListener("click", () => {
  overlayEl.classList.remove("hidden");
  planterActive = true;
  planterStage = "packet";
  waterLevel = 0;
  growthLevel = 0;
  seedDropProgress = 0;
  waterDrops = [];
  soilPuffs = [];
  waterMeterFill.style.width = "0%";
  stagePill.textContent = "Step 1 · Seed Packet";
  plantInstruction.textContent = "Tap the seed packet to plant Iantè’s tulip bulbs";
  seedPacketBtn.classList.remove("hidden");
  waterCanBtn.classList.add("hidden");

  initPlantedTulips();
  resizePlantCanvas();
  requestAnimationFrame(drawPlanterScene);
});

backToBouquetBtn.addEventListener("click", () => {
  planterActive = false;
  watering = false;
  overlayEl.classList.add("hidden");
});

seedPacketBtn.addEventListener("click", () => {
  if (planterStage !== "packet") return;
  planterStage = "seeding";
  seedDropProgress = 0;
  stagePill.textContent = "Planting bulbs…";
  plantInstruction.textContent = "Dropping 5 rare tulip bulbs into the soil…";
});

waterCanBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (planterStage !== "water") return;
  watering = true;
  waterCanBtn.classList.add("pressing");
  waterBtnLabel.textContent = "Watering…";
});

function stopWatering() {
  if (!watering) return;
  watering = false;
  waterCanBtn.classList.remove("pressing");
  waterBtnLabel.textContent = "Hold to Water";

  // Allow quick taps to also advance watering cleanly
  if (planterStage === "water" && waterLevel < 1) {
    waterLevel = Math.min(1, waterLevel + 0.16);
    const { bedX, bedY, bedW } = getSoilGeometry();
    spawnWaterDrops(bedX, bedY, bedW);
  }
}

waterCanBtn.addEventListener("pointerup", stopWatering);
waterCanBtn.addEventListener("pointercancel", stopWatering);
waterCanBtn.addEventListener("pointerleave", stopWatering);

plantCanvas.addEventListener("pointerdown", (e) => {
  if (planterStage !== "grown") return;
  const rect = plantCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  let best = null;
  let bestDist = Infinity;
  plantedTulips.forEach((pt) => {
    const d = Math.hypot(x - pt.headX, y - (pt.headY - 22));
    if (d < 54 && d < bestDist) {
      best = pt;
      bestDist = d;
    }
  });

  if (best) {
    open3DInspector(best.index);
  }
});

/* =========================================================
   HIGH-DETAIL 3D THREE.JS TULIP INSPECTOR
   ========================================================= */
let threeScene = null;
let threeCamera = null;
let threeRenderer = null;
let threeControls = null;
let threeFlowerGroup = null;
let threePollenPoints = null;
let current3DIndex = 0;
let threeRafId = null;

function createPetalMaps(variety) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");

  const b = document.createElement("canvas");
  b.width = 512;
  b.height = 512;
  const bg = b.getContext("2d");

  // Rich botanical gradient matching real tulip petals (pale sage-cream claw -> deep throat -> saturated mid -> luminous blush edge)
  const grad = g.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0.0, "#c8cfa2");
  grad.addColorStop(0.05, variety.throatColor);
  grad.addColorStop(0.18, variety.baseColor);
  grad.addColorStop(0.58, variety.midColor);
  grad.addColorStop(0.92, variety.tipColor);
  grad.addColorStop(1.0, variety.tipColor);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle translucent edge halo
  const edgeGrad = g.createLinearGradient(0, 0, 512, 0);
  edgeGrad.addColorStop(0.0, "rgba(255, 250, 248, 0.22)");
  edgeGrad.addColorStop(0.14, "rgba(255, 255, 255, 0)");
  edgeGrad.addColorStop(0.86, "rgba(255, 255, 255, 0)");
  edgeGrad.addColorStop(1.0, "rgba(255, 250, 248, 0.22)");
  g.fillStyle = edgeGrad;
  g.fillRect(0, 0, 512, 512);

  // Neutral mid-grey bump base
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, 512, 512);

  // Fine organic botanical micro-striations (delicate color + subtle bump relief)
  for (let i = 0; i < 56; i++) {
    const t = i / 55;
    const x = t * 512;
    const startX = 256 + (x - 256) * 0.25;
    const ctrlX = 256 + (x - 256) * 0.9;

    g.beginPath();
    g.moveTo(startX, 512);
    g.quadraticCurveTo(ctrlX, 256, x, 8);
    g.strokeStyle = i % 2 === 0 ? "rgba(255, 255, 255, 0.065)" : "rgba(55, 10, 24, 0.05)";
    g.lineWidth = i % 5 === 0 ? 1.8 : 1.0;
    g.stroke();

    bg.beginPath();
    bg.moveTo(startX, 512);
    bg.quadraticCurveTo(ctrlX, 256, x, 8);
    bg.strokeStyle = i % 2 === 0 ? "rgba(210, 210, 210, 0.4)" : "rgba(105, 105, 105, 0.35)";
    bg.lineWidth = i % 5 === 0 ? 2.0 : 1.2;
    bg.stroke();
  }

  // Velvety cellular micro-grain
  for (let n = 0; n < 1800; n++) {
    const nx = Math.random() * 512;
    const ny = Math.random() * 512;
    bg.fillStyle = n % 2 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)";
    bg.fillRect(nx, ny, 1.4, 3.5);
  }

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.anisotropy = 4;
  return { colorMap, bumpMap };
}

function createLeafMaps(stemColor) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");

  const b = document.createElement("canvas");
  b.width = 256;
  b.height = 512;
  const bg = b.getContext("2d");

  // Glaucous sage-green palette matching real tulip foliage
  const grad = g.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0, "#466e4c");
  grad.addColorStop(0.45, "#5e8c64");
  grad.addColorStop(0.88, "#7da880");
  grad.addColorStop(1, "#94ba95");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);

  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 24; i++) {
    const x = (i / 23) * 256;
    g.beginPath();
    g.moveTo(128 + (x - 128) * 0.25, 512);
    g.lineTo(x, 0);
    g.strokeStyle = i === 11 || i === 12 ? "rgba(220, 240, 210, 0.22)" : "rgba(255, 255, 255, 0.06)";
    g.lineWidth = i === 11 || i === 12 ? 2.6 : 1.0;
    g.stroke();

    bg.beginPath();
    bg.moveTo(128 + (x - 128) * 0.25, 512);
    bg.lineTo(x, 0);
    bg.strokeStyle = "rgba(205, 205, 205, 0.38)";
    bg.lineWidth = 1.4;
    bg.stroke();
  }

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  return { colorMap, bumpMap };
}

function buildSculptedPetalGeometry(
  halfAngle = 0.72,
  height = 1.38,
  baseRadius = 0.07,
  bellyRadius = 0.42,
  tipRadius = 0.27,
  rufflePhase = 0
) {
  const geo = new THREE.PlaneGeometry(1, height, 30, 38);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const u = Math.max(-1, Math.min(1, pos.getX(i) * 2)); // -1..1
    const y = pos.getY(i) + height * 0.5;
    const v = Math.max(0, Math.min(1, y / height)); // 0..1

    // Real tulip goblet/egg-cup radial curve: gently rounded base, full belly at v~0.42, soft inward curve at top
    const eggCurve = Math.sin(v * Math.PI * 0.85);
    const rCenter =
      baseRadius +
      (bellyRadius - baseRadius) * eggCurve +
      (tipRadius - baseRadius) * Math.pow(v, 2.2) * 0.25;

    // Broadly obovate silhouette (wider upper half, rounded dome at top — never a sharp spear)
    let domeWidth;
    if (v < 0.62) {
      const tLow = v / 0.62;
      domeWidth = 0.66 + 0.34 * Math.sin(tLow * Math.PI * 0.5);
    } else {
      const tTop = (v - 0.62) / 0.38;
      domeWidth = Math.sqrt(Math.max(0, 1 - tTop * tTop * 0.96));
    }
    const theta = u * halfAngle * domeWidth;

    const r =
      rCenter +
      (1 - u * u) * 0.015 * Math.sin(v * Math.PI) +
      Math.sin(u * 3.8 + rufflePhase) * 0.005 * Math.pow(v, 2.0);
    const nx = r * Math.sin(theta);
    const nz = r * Math.cos(theta);

    // Broadly rounded upper dome curve (matches real tulip_sky.jpg silhouette)
    const tipArch = Math.pow(v, 2.2) * (1 - u * u) * 0.075;
    const ny = y + tipArch;

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

function buildSculptedLeafGeometry(width = 0.64, height = 2.05) {
  const geo = new THREE.PlaneGeometry(width, height, 20, 32);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + height * 0.5;
    const u = Math.max(-1, Math.min(1, x / (width * 0.5)));
    const v = Math.max(0, Math.min(1, y / height));

    // Broad tulip leaf tapering cleanly to a single hooded tip (no V-notch)
    const taper = v < 0.55 ? 0.55 + 0.45 * Math.sin((v / 0.55) * Math.PI * 0.5) : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.55) / 0.45, 2)));
    const wave = Math.sin(v * Math.PI * 2.0) * 0.035 * v * (1 - v * 0.6);
    const nx = x * taper + wave;
    // Deep boat-like U-channel converging smoothly at the tip
    const tipFade = 1 - Math.pow(v, 2.5);
    const channel = ((1 - u * u) * -0.075 * Math.sin(v * Math.PI * 0.85) + Math.abs(u) * 0.035) * tipFade;
    const arch = Math.pow(v, 1.85) * 0.62;
    pos.setXYZ(i, nx, y * (1 - v * 0.1), arch + channel);
  }

  geo.computeVertexNormals();
  return geo;
}

function build3DTulip(variety) {
  const group = new THREE.Group();
  const { colorMap: petalTex, bumpMap: petalBump } = createPetalMaps(variety);
  const { colorMap: leafTex, bumpMap: leafBump } = createLeafMaps(variety.stemColor);

  const petalMat = new THREE.MeshPhysicalMaterial({
    map: petalTex,
    bumpMap: petalBump,
    bumpScale: 0.016,
    roughness: 0.3,
    metalness: 0.0,
    transmission: 0.14,
    thickness: 0.32,
    ior: 1.42,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    sheen: 0.75,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(variety.tipColor),
    side: THREE.DoubleSide,
  });

  // Curved 3D stem
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.35, 0),
    new THREE.Vector3(-0.05, -1.5, 0.04),
    new THREE.Vector3(0.03, -0.6, -0.02),
    new THREE.Vector3(0, 0.04, 0),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 32, 0.056, 16, false);
  const stemMat = new THREE.MeshPhysicalMaterial({
    color: "#6b966b",
    roughness: 0.62,
    clearcoat: 0.08,
  });
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  group.add(stemMesh);

  // Seamless tapered stem-to-receptacle transition (seats outer petals at 0.088 with zero gap)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.056, 0.12, 22), stemMat);
  collar.position.set(0, -0.005, 0);
  group.add(collar);

  const receptacle = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 16), stemMat);
  receptacle.position.set(0, 0.03, 0);
  receptacle.scale.set(1.0, 0.55, 1.0);
  group.add(receptacle);

  // Two sculpted glaucous 3D arching leaves
  const leafGeo = buildSculptedLeafGeometry();
  const leafMat = new THREE.MeshPhysicalMaterial({
    map: leafTex,
    bumpMap: leafBump,
    bumpScale: 0.012,
    roughness: 0.65,
    clearcoat: 0.08,
    side: THREE.DoubleSide,
  });

  const attachLeaf = (tStem, yaw, tiltOut, scale) => {
    const ptOnStem = stemCurve.getPointAt(tStem);
    const leafPivot = new THREE.Group();
    leafPivot.position.copy(ptOnStem);
    leafPivot.rotation.y = yaw;

    const leafMesh = new THREE.Mesh(leafGeo, leafMat);
    leafMesh.scale.setScalar(scale);
    // Offset outward past stem radius (0.056) so it hugs the stem without clipping
    leafMesh.position.set(0, 0, 0.064);
    leafMesh.rotation.x = tiltOut;
    leafPivot.add(leafMesh);
    group.add(leafPivot);
  };

  attachLeaf(0.28, 0.45, 0.24, 1.0);
  attachLeaf(0.45, Math.PI + 0.65, 0.28, 0.82);

  // 3 Inner Petals + 3 Outer Petals on concentric polar shells (matching real obovate tulip cup)
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const innerH = 1.24 + (i % 2) * 0.04;
    const outerH = 1.32 + ((i + 1) % 2) * 0.05;
    const innerGeo = buildSculptedPetalGeometry(0.75, innerH, 0.04, 0.34, 0.21, i * 1.3);
    const outerGeo = buildSculptedPetalGeometry(0.84, outerH, 0.088, 0.42, 0.27, i * 1.7 + 0.8);

    const innerPivot = new THREE.Group();
    innerPivot.rotation.y = angle;
    const innerPetal = new THREE.Mesh(innerGeo, petalMat);
    innerPivot.add(innerPetal);
    group.add(innerPivot);

    const outerPivot = new THREE.Group();
    outerPivot.rotation.y = angle + Math.PI / 3;
    const outerPetal = new THREE.Mesh(outerGeo, petalMat);
    outerPivot.add(outerPetal);

    // Crystal-clear refractive 3D dew drops seated cleanly on the outer petal surface
    if (i < 2) {
      const dewGeo = new THREE.SphereGeometry(0.022, 20, 20);
      const dewMat = new THREE.MeshPhysicalMaterial({
        color: "#ffffff",
        roughness: 0.02,
        metalness: 0.0,
        transmission: 0.92,
        ior: 1.33,
        thickness: 0.08,
        clearcoat: 1.0,
      });
      const uD = i === 0 ? 0.16 : -0.14;
      const vD = i === 0 ? 0.48 : 0.54;
      const eggD = Math.sin(vD * Math.PI * 0.85);
      const rCenterD = 0.088 + (0.42 - 0.088) * eggD + (0.27 - 0.088) * Math.pow(vD, 2.2) * 0.25;
      const domeD = 0.66 + 0.34 * Math.sin((vD / 0.62) * Math.PI * 0.5);
      const thetaD = uD * 0.84 * domeD;
      const rSurface = rCenterD + (1 - uD * uD) * 0.015 * Math.sin(vD * Math.PI) + 0.012;
      const yD = vD * outerH + Math.pow(vD, 2.2) * (1 - uD * uD) * 0.075;

      const dew = new THREE.Mesh(dewGeo, dewMat);
      dew.position.set(rSurface * Math.sin(thetaD), yD, rSurface * Math.cos(thetaD));
      dew.rotation.y = thetaD;
      dew.scale.set(1, 1.15, 0.55);
      outerPivot.add(dew);
    }

    group.add(outerPivot);
  }

  // Real-photo accurate 3-sided Pistil, drooping 3-lobed Stigma, & 6 tapering Stamens (tulip_pistil.jpg)
  const pistilMat = new THREE.MeshPhysicalMaterial({
    color: "#ecf0ba",
    roughness: 0.48,
    sheen: 0.35,
  });
  // 3-sided prismatic ovary column
  const pistil = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.48, 6), pistilMat);
  pistil.position.y = 0.29;
  group.add(pistil);

  // 3 thick drooping stigma lobes curling outward & slightly down from top of column
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2;
    const lobePivot = new THREE.Group();
    lobePivot.position.set(0, 0.53, 0);
    lobePivot.rotation.y = la;

    const lobeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0.01),
      new THREE.Vector3(0, 0.028, 0.045),
      new THREE.Vector3(0, 0.005, 0.075),
      new THREE.Vector3(0, -0.045, 0.082),
    ]);
    const lobeMesh = new THREE.Mesh(new THREE.TubeGeometry(lobeCurve, 12, 0.022, 10, false), pistilMat);
    lobePivot.add(lobeMesh);

    const lobeTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), pistilMat);
    lobeTip.position.set(0, -0.045, 0.082);
    lobePivot.add(lobeTip);
    group.add(lobePivot);
  }

  const filamentMat = new THREE.MeshStandardMaterial({ color: "#e8df9e", roughness: 0.55 });
  const antherMat = new THREE.MeshStandardMaterial({
    color: "#d49828",
    emissive: "#5e3606",
    emissiveIntensity: 0.25,
    roughness: 0.65,
  });

  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2 + Math.PI / 6;
    const stamenPivot = new THREE.Group();
    stamenPivot.rotation.y = a;

    const arm = new THREE.Group();
    arm.position.set(0, 0.06, 0.085);
    arm.rotation.x = 0.22;

    // Flattened tapering filament
    const filament = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.02, 0.26, 10), filamentMat);
    filament.position.y = 0.13;
    filament.scale.set(1.25, 1, 0.7);
    arm.add(filament);

    // Long velvety pollen anther reaching ~75% up the pistil
    const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.15, 8, 12), antherMat);
    anther.position.y = 0.32;
    anther.scale.set(1.15, 1, 0.8);
    arm.add(anther);

    stamenPivot.add(arm);
    group.add(stamenPivot);
  }

  group.position.y = 0.08;
  return group;
}

function initThreeScene() {
  if (threeRenderer) return;
  const w = threeMount.clientWidth || window.innerWidth;
  const h = threeMount.clientHeight || window.innerHeight;

  threeScene = new THREE.Scene();
  threeCamera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
  threeCamera.position.set(0.35, 1.55, 5.1);

  threeRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  threeRenderer.setSize(w, h);
  threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  threeRenderer.toneMappingExposure = 1.18;
  threeMount.appendChild(threeRenderer.domElement);

  // Real studio environment reflections for waxy petals & dew drops
  const pmrem = new THREE.PMREMGenerator(threeRenderer);
  threeScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  threeScene.environmentIntensity = 0.55;
  pmrem.dispose();

  threeControls = new OrbitControls(threeCamera, threeRenderer.domElement);
  threeControls.enableDamping = true;
  threeControls.dampingFactor = 0.06;
  threeControls.enablePan = false;
  threeControls.minDistance = 2.6;
  threeControls.maxDistance = 7.0;
  threeControls.target.set(0, 0.15, 0);

  // Studio Lighting + Warm Backlight for Subsurface Petal Glow
  const hemi = new THREE.HemisphereLight("#ffeef4", "#2b1b2e", 0.95);
  threeScene.add(hemi);

  const keyLight = new THREE.DirectionalLight("#fff6ea", 2.0);
  keyLight.position.set(2.8, 4.2, 3.2);
  threeScene.add(keyLight);

  const rimLight = new THREE.DirectionalLight("#ff9ec4", 1.5);
  rimLight.position.set(-3.2, 2.2, -2.5);
  threeScene.add(rimLight);

  const backLight = new THREE.DirectionalLight("#fff0dd", 1.25);
  backLight.position.set(0.2, 2.0, -3.5);
  threeScene.add(backLight);

  // Floating golden pollen motes
  const count = 42;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 4.2;
    positions[i * 3 + 1] = (Math.random() - 0.3) * 3.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({
    color: "#ffe49e",
    size: 0.035,
    transparent: true,
    opacity: 0.72,
  });
  threePollenPoints = new THREE.Points(pGeo, pMat);
  threeScene.add(threePollenPoints);
}

function loadVarietyIn3D(index) {
  current3DIndex = (index + VARIETIES.length) % VARIETIES.length;
  const v = VARIETIES[current3DIndex];

  inspectorVariety.textContent = `Variety ${current3DIndex + 1} of ${VARIETIES.length}`;
  inspectorTitle.textContent = v.name;
  inspectorDesc.textContent = v.desc;

  if (threeFlowerGroup) {
    threeScene.remove(threeFlowerGroup);
  }
  threeFlowerGroup = build3DTulip(v);
  threeScene.add(threeFlowerGroup);
}

function animate3D() {
  if (inspectorEl.classList.contains("hidden")) return;
  if (threeFlowerGroup) {
    threeFlowerGroup.rotation.y += 0.0035;
  }
  if (threePollenPoints) {
    threePollenPoints.rotation.y -= 0.0012;
  }
  threeControls.update();
  threeRenderer.render(threeScene, threeCamera);
  threeRafId = requestAnimationFrame(animate3D);
}

function open3DInspector(index) {
  inspectorEl.classList.remove("hidden");
  initThreeScene();

  const w = threeMount.clientWidth || window.innerWidth;
  const h = threeMount.clientHeight || window.innerHeight;
  threeCamera.aspect = w / h;
  threeCamera.updateProjectionMatrix();
  threeRenderer.setSize(w, h);

  loadVarietyIn3D(index);
  if (threeRafId) cancelAnimationFrame(threeRafId);
  animate3D();
}

inspectorClose.addEventListener("click", () => {
  inspectorEl.classList.add("hidden");
  if (threeRafId) cancelAnimationFrame(threeRafId);
});

prevTulipBtn.addEventListener("click", () => loadVarietyIn3D(current3DIndex - 1));
nextTulipBtn.addEventListener("click", () => loadVarietyIn3D(current3DIndex + 1));
