const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

// ---------- CANVAS ----------
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener("resize", resize);

// ---------- HAND TRACKING ----------
const hands = new Hands({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.8,
  minTrackingConfidence: 0.8,
});

// ---------- MESSAGES ----------
const messages = [
  "I MADE MISTAKES",
  "YOU DESERVE LOVE",
  "ILL BE THE BEST VERSION FOR YOU",
  "LETS JUST GIVE IT ONE MORE CHANCE",
  "STAY WITH ME!",
  "I LOVE YOU"
];
let currentMessage = 0;

// ---------- PARTICLES ----------
let particles = [];
let blend = 0;
let grip = 0;
let rotationY = 0;
let lastPalmX = null;
let gestureLock = false;
let time = 0;

class Particle {
  constructor(tx, ty) {
    this.tx = tx;
    this.ty = ty;

    this.sx = Math.random() * canvas.width;
    this.sy = Math.random() * canvas.height;

    this.x = this.sx;
    this.y = this.sy;

    this.vx = 0;
    this.vy = 0;
    this.size = 1.6;
  }

  update() {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    const ox = this.tx - cx;
    const oy = this.ty - cy;

    const cosY = Math.cos(rotationY);
    const sinY = Math.sin(rotationY);

    const depth = 450;
    const scale3D = depth / (depth + ox * sinY);

    const rx = ox * cosY * scale3D;
    const ry = oy * scale3D;

    const textX = cx + rx;
    const textY = cy + ry;

    const targetX = this.sx * (1 - blend) + textX * blend;
    const targetY = this.sy * (1 - blend) + textY * blend;

    this.vx += (targetX - this.x) * 0.02;
    this.vy += (targetY - this.y) * 0.02;

    this.vx *= 0.88;
    this.vy *= 0.88;

    this.x += this.vx;
    this.y += this.vy;
  }

  draw() {
    const pulse = blend > 0.95 ? Math.sin(time * 0.04) * 0.3 : 0;
    const r = this.size + pulse;

    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.shadowBlur = 6;
    ctx.shadowColor = "rgba(255,180,200,0.6)";
    ctx.fillStyle = "rgba(255,230,240,0.95)";
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

// ---------- TEXT WRAPPING ----------
function wrapText(ctx, text, maxWidth, fontSize) {
  ctx.font = `bold ${fontSize}px Arial`;
  const words = text.split(" ");
  const lines = [];
  let current = "";

  words.forEach(word => {
    const test = current + word + " ";
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(current.trim());
      current = word + " ";
    } else {
      current = test;
    }
  });

  lines.push(current.trim());
  return lines;
}

// ---------- TEXT → PARTICLES ----------
function initTextParticles(text) {
  const off = document.createElement("canvas");
  const offCtx = off.getContext("2d");

  off.width = canvas.width;
  off.height = canvas.height;

  let fontSize = 140;
  let lines = [];

  // Shrink font until text fits nicely
  do {
    lines = wrapText(offCtx, text, canvas.width * 0.7, fontSize);
    fontSize -= 4;
  } while (lines.length > 3 && fontSize > 60);

  const lineHeight = fontSize * 1.2;
  const totalHeight = lines.length * lineHeight;
  let startY = off.height / 2 - totalHeight / 2;

  offCtx.clearRect(0, 0, off.width, off.height);
  offCtx.fillStyle = "white";
  offCtx.textAlign = "center";
  offCtx.textBaseline = "top";
  offCtx.font = `bold ${fontSize}px Arial`;

  lines.forEach((line, i) => {
    offCtx.fillText(line, off.width / 2, startY + i * lineHeight);
  });

  const img = offCtx.getImageData(0, 0, off.width, off.height);
  particles = [];

  for (let y = 0; y < img.height; y += 6) {
    for (let x = 0; x < img.width; x += 6) {
      const i = (y * img.width + x) * 4;
      if (img.data[i + 3] > 180) {
        particles.push(new Particle(x, y));
      }
    }
  }
}

initTextParticles(messages[currentMessage]);

// ---------- HAND INPUT ----------
hands.onResults((results) => {
  if (!results || !results.multiHandLandmarks?.length) {
    grip += (0 - grip) * 0.05;
    gestureLock = false;
    lastPalmX = null;
    return;
  }

  const lm = results.multiHandLandmarks[0];
  const palm = lm[0];

  const tips = [8, 12, 16, 20];
  let folded = 0;
  tips.forEach(i => { if (lm[i].y > lm[i - 2].y) folded++; });

  const g = folded / tips.length;

  if (blend > 0.9) {
    if (g < 0.4) grip += (g - grip) * 0.15;
    else grip += (1 - grip) * 0.08;
  } else {
    grip += (g - grip) * 0.15;
  }

  if (g > 0.9 && blend > 0.95) {
    if (lastPalmX !== null) {
      rotationY += (palm.x - lastPalmX) * 4;
    }
  } else {
    rotationY *= 0.96;
    lastPalmX = null;
  }

  // Peace sign → next message (locked)
  const indexUp = lm[8].y < lm[6].y;
  const middleUp = lm[12].y < lm[10].y;

  if (indexUp && middleUp && !gestureLock) {
    currentMessage = (currentMessage + 1) % messages.length;
    initTextParticles(messages[currentMessage]);
    gestureLock = true;
  }

  if (!indexUp && !middleUp) gestureLock = false;

  lastPalmX = palm.x;
});

// ---------- LOOP ----------
function animate() {
  time++;
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  blend += (grip - blend) * 0.06;

  particles.forEach(p => {
    p.update();
    p.draw();
  });

  requestAnimationFrame(animate);
}
animate();

// ---------- CAMERA ----------
const camera = new Camera(video, {
  onFrame: async () => {
    await hands.send({ image: video });
  },
  width: 640,
  height: 480,
});

camera.start();
