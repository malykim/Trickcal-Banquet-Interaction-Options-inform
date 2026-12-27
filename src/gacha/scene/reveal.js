import { drawStack } from './paperFlip.js';

// 도장을 찍은 뒤의 연출: 계획서가 넘어감 → 등급별 광채 → 흰 화면
// 좌표는 무대 단위(폭 600 × 높이 700). 캔버스는 화면 전체라서 무대 밖까지 그림
const PAPER = { x: 46, y: 76, width: 392, height: 564 }; // 기울이기 전 계획서 앞면
const PAPER_PIVOT = { x: 240, y: 360, angle: -2 * Math.PI / 180 };
const LIGHT_CENTER = { x: 242, y: 400 };
const PAGE_RESOLUTION = 2; // 종이 그림 해상도 배율

const FLIP_TIME = 640; // 계획서가 넘어가는 시간 (ms)
const PAGE_START = 280; // 첫 뒷장이 넘어가기 시작하는 때
const PAGE_INTERVAL = 85;
const PAGE_TIME = 460;
const LIGHT_TIME = 840; // 빛이 차오르는 시간
const TURN_TIME = 600; // 금빛에서 무지개로 바뀌는 시간
const WHITE_TIME = 840; // 빛이 화면을 다 덮는 시간

const GOLD = ['#fff3b0', '#ffd34d'];
const RAINBOW = ['#ff7a96', '#ffb45e', '#ffe76a', '#8cec8f', '#66d2ff', '#b592ff'];
const PALE = ['#ffffff', '#fff6e2'];

// 등급별 광채. hold: 서류가 다 넘어간 뒤 빛을 보여주는 시간, turn: 색이 바뀌는 때(서류가 다 넘어간 뒤 ms)
const LIGHTS = {
  1: { hold: 700, layers: [{ colors: PALE, tint: '#ffffff', tintAlpha: 0.16, rayAlpha: 0.34 }], sparkles: 0 },
  2: { hold: 1600, layers: [{ colors: GOLD, tint: '#ffb21c', tintAlpha: 0.62, rayAlpha: 0.66 }], sparkles: 6 },
  3: {
    hold: 3000,
    turn: 900,
    layers: [
      { colors: GOLD, tint: '#ffb21c', tintAlpha: 0.62, rayAlpha: 0.66 },
      { colors: RAINBOW, tint: '#a878ec', tintAlpha: 0.66, rayAlpha: 0.7 },
    ],
    sparkles: 12,
  },
};

// 반짝이 위치와 크기 (무대 단위)
const SPARKLES = [[520, 400, 26], [60, 290, 20], [490, 660, 23], [80, 670, 18], [540, 170, 19], [300, 690, 17], [30, 480, 16], [560, 550, 17], [170, 720, 15], [410, 760, 18], [20, 130, 17], [500, 40, 15]];

const clamp = (x) => Math.min(1, Math.max(0, x));
const easeInOut = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

const createCanvas = (width, height, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  return canvas;
};

const tiltPaper = (ctx, direction = 1) => {
  ctx.translate(PAPER_PIVOT.x, PAPER_PIVOT.y);
  ctx.rotate(PAPER_PIVOT.angle * direction);
  ctx.translate(-PAPER_PIVOT.x, -PAPER_PIVOT.y);
};

const createPage = (draw) => createCanvas(PAPER.width * PAGE_RESOLUTION, PAPER.height * PAGE_RESOLUTION, (ctx) => {
  ctx.fillStyle = '#fdf5e6';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(PAGE_RESOLUTION, PAGE_RESOLUTION);
  draw(ctx);
});

// 화면에 보이던 계획서와 도장 그림에서 기울기를 풀어 넘길 종이를 만듦
const createSheets = ({ paper, mark, page }, pageCount) => {
  const drawPlaced = (ctx, item) => { if (item.img) ctx.drawImage(item.img, item.x, item.y, item.width, item.height); };
  const planFront = createPage((ctx) => {
    ctx.translate(-PAPER.x, -PAPER.y);
    tiltPaper(ctx, -1);
    drawPlaced(ctx, paper);
    drawPlaced(ctx, mark);
  });
  const pageFront = createPage((ctx) => { if (page) ctx.drawImage(page, 0, 0, PAPER.width, PAPER.height); });
  const createBack = (front, alpha) => createPage((ctx) => {
    ctx.fillStyle = '#f6ebd2';
    ctx.fillRect(0, 0, PAPER.width, PAPER.height);
    ctx.globalAlpha = alpha; // 뒷면에 비치는 앞면 글자
    ctx.translate(PAPER.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(front, 0, 0, PAPER.width, PAPER.height);
  });
  const pageSheet = { ...PAPER, front: pageFront, back: createBack(pageFront, 0.12) };
  return [{ ...PAPER, front: planFront, back: createBack(planFront, 0.2) }, ...Array(pageCount).fill(pageSheet)];
};

const drawTint = (ctx, { tint, tintAlpha }, alpha, bounds) => {
  ctx.globalAlpha = alpha * tintAlpha;
  ctx.fillStyle = tint;
  ctx.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
  ctx.globalAlpha = 1;
};

const drawRays = (ctx, { colors, rayAlpha }, alpha, time, bounds) => {
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha * rayAlpha;
  const count = 24;
  const reach = Math.hypot(bounds.width, bounds.height);
  for (let i = 0; i < count; i++) {
    const angle = i * 2 * Math.PI / count + time * 0.000125;
    const spread = i % 2 ? 0.045 : 0.085;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(LIGHT_CENTER.x, LIGHT_CENTER.y);
    ctx.lineTo(LIGHT_CENTER.x + reach * Math.cos(angle - spread), LIGHT_CENTER.y + reach * Math.sin(angle - spread));
    ctx.lineTo(LIGHT_CENTER.x + reach * Math.cos(angle + spread), LIGHT_CENTER.y + reach * Math.sin(angle + spread));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

const drawSparkle = (ctx, x, y, size) => {
  if (size <= 0) return;
  const inner = size * 0.14;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + inner, y - inner, x + size * 0.8, y);
  ctx.quadraticCurveTo(x + inner, y + inner, x, y + size);
  ctx.quadraticCurveTo(x - inner, y + inner, x - size * 0.8, y);
  ctx.quadraticCurveTo(x - inner, y - inner, x, y - size);
  ctx.fill();
};

const drawGlow = (ctx, radius, alpha) => {
  if (alpha <= 0) return;
  const { x, y } = LIGHT_CENTER;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
  gradient.addColorStop(0.55, `rgba(255, 255, 255, ${alpha * 0.8})`);
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

// canvas: 화면 전체 캔버스, stage: 무대 요소, images: { paper, mark, page }, tier: 광채 등급(1~3), pageCount: 뒷장 수
// 화면이 흰색으로 다 덮이면 완료
export const playReveal = ({ canvas, stage, images, tier, pageCount }) => new Promise((resolve, reject) => {
  const ctx = canvas.getContext('2d');
  const sheets = createSheets(images, pageCount);
  const light = LIGHTS[tier];
  const flipEnd = PAGE_START + (pageCount - 1) * PAGE_INTERVAL + PAGE_TIME;
  const lightStart = flipEnd - 420; // 마지막 장이 들리면서 빛이 새어 나옴
  const whiteStart = flipEnd + light.hold;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  let slowFrames = 0;
  let lastTime = 0;
  // 종이 자리의 흰 빛 (번짐은 느려서 한 번만 그려 둠)
  const GLOW_MARGIN = 70;
  const paperGlow = createCanvas(PAPER.width + GLOW_MARGIN * 2, PAPER.height + GLOW_MARGIN * 2, (g) => {
    g.shadowColor = '#fff';
    g.shadowBlur = 50;
    g.fillStyle = tier === 1 ? '#fffaf0' : '#fff';
    for (let i = 0; i < 2; i++) g.fillRect(GLOW_MARGIN, GLOW_MARGIN, PAPER.width, PAPER.height);
  });
  let startTime = null;

  const drawFrame = (time) => {
    const canvasRect = canvas.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const width = Math.round(canvasRect.width * pixelRatio);
    const height = Math.round(canvasRect.height * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const scale = stageRect.width / 600;
    const offsetX = (stageRect.left - canvasRect.left) / scale;
    const offsetY = (stageRect.top - canvasRect.top) / scale;
    const bounds = { x: -offsetX, y: -offsetY, width: canvasRect.width / scale, height: canvasRect.height / scale };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale * pixelRatio, 0, 0, scale * pixelRatio, offsetX * scale * pixelRatio, offsetY * scale * pixelRatio);

    const lightAlpha = easeInOut((time - lightStart) / LIGHT_TIME);
    const turn = light.turn ? easeInOut((time - flipEnd - light.turn) / TURN_TIME) : 0;
    const layers = [[light.layers[0], lightAlpha * (1 - turn)]];
    if (turn > 0) layers.push([light.layers[1], turn]);
    layers.forEach(([layer, alpha]) => drawTint(ctx, layer, alpha, bounds));
    if (time >= lightStart) {
      ctx.save();
      tiltPaper(ctx);
      ctx.drawImage(paperGlow, PAPER.x - GLOW_MARGIN, PAPER.y - GLOW_MARGIN);
      ctx.restore();
    }
    layers.forEach(([layer, alpha]) => drawRays(ctx, layer, alpha, time, bounds));

    ctx.save();
    tiltPaper(ctx);
    drawStack(ctx, sheets, sheets.map((_, i) => easeInOut(i === 0 ? time / FLIP_TIME : (time - PAGE_START - (i - 1) * PAGE_INTERVAL) / PAGE_TIME)));
    ctx.restore();

    // 서류가 다 넘어간 뒤 빛이 커짐. 색이 바뀌는 순간에는 한 번 더 번쩍임
    const swell = easeInOut((time - flipEnd + 200) / (light.hold + 200));
    const burst = light.turn ? Math.max(0, 1 - Math.abs(time - flipEnd - light.turn - 240) / 520) : 0;
    drawGlow(ctx, (tier === 1 ? 180 : 260) + swell * 120 + burst * 260, lightAlpha * (tier === 1 ? 0.7 : 0.9));
    ctx.fillStyle = '#fffbe0';
    SPARKLES.slice(0, light.sparkles).forEach(([x, y, size], i) => {
      drawSparkle(ctx, x, y, size * clamp((time - flipEnd) / 400) * (0.55 + 0.45 * Math.sin(time * 0.0045 + i * 1.9)));
    });

    const white = clamp((time - whiteStart) / WHITE_TIME);
    if (white > 0) {
      drawGlow(ctx, 260 + white * Math.hypot(bounds.width, bounds.height) * 1.6, 1);
      ctx.globalAlpha = white * white;
      ctx.fillStyle = '#fff';
      ctx.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
      ctx.globalAlpha = 1;
    }
  };

  const tick = (now) => {
    if (!canvas.isConnected) { // 건너뛰기로 화면이 사라짐
      resolve();
      return;
    }
    startTime ??= now;
    const time = now - startTime;
    // 느린 기기에서는 캔버스 해상도를 낮춰 끊김을 줄임
    if (time - lastTime > 30 && ++slowFrames === 6) pixelRatio = Math.min(pixelRatio, 1);
    lastTime = time;
    try {
      drawFrame(Math.min(time, whiteStart + WHITE_TIME));
    } catch (err) {
      reject(err);
      return;
    }
    if (time < whiteStart + WHITE_TIME) requestAnimationFrame(tick);
    else resolve();
  };
  requestAnimationFrame(tick);
});
