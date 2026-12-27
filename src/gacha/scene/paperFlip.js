// 종이 한 장이 위쪽 변을 축으로, 아래쪽 끝부터 말려 올라가 뒤로 넘어가는 모습을 캔버스에 그림
const STRIPS = 44; // 종이를 가로 띠로 나눈 수
const OUTLINE = '#4a2c26';
const SHADE = '90, 62, 30';

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// 진행도 p(0: 평평 ~ 1: 다 넘어감)일 때, 축에서 s(0~1)만큼 떨어진 곳의 종이 각도
const getAngle = (p, s) => smooth(p * 2.1 - (1 - s) * 1.1) * 178 * Math.PI / 180;

// 화면에 보이는 띠의 위치: y는 세로 위치, scale은 가까울수록 커지는 폭 배율
const getCurve = (p, height) => {
  const points = [];
  const step = height / STRIPS;
  let y = 0;
  let z = 0;
  for (let i = 0; i <= STRIPS; i++) {
    const angle = getAngle(p, i / STRIPS);
    points.push({ y: y - z * 0.5, scale: 1 + z / 1500, angle });
    y += step * Math.cos(angle);
    z += step * Math.sin(angle);
  }
  return points;
};

// sheet: { front, back, x, y, width, height } (front, back은 그림 또는 캔버스)
export const drawSheet = (ctx, sheet, p) => {
  const { x, y, width, height } = sheet;
  if (p <= 0) {
    ctx.drawImage(sheet.front, x, y, width, height);
    return;
  }

  const points = getCurve(p, height);
  const centerX = x + width / 2;
  const left = (i) => centerX - width / 2 * points[i].scale;
  const right = (i) => centerX + width / 2 * points[i].scale;

  // 앞면이 보이는 구간(0 ~ fold)과 말려서 뒷면이 보이는 구간(fold ~ 끝)
  let fold = 0;
  while (fold < STRIPS && points[fold + 1].y > points[fold].y) fold++;

  const drawFace = (image, from, to) => {
    const isFront = image === sheet.front;
    const rowHeight = image.height / STRIPS;
    for (let i = from; i < to; i++) {
      const top = y + Math.min(points[i].y, points[i + 1].y);
      const stripHeight = Math.abs(points[i + 1].y - points[i].y) + 0.8; // 띠 사이 틈 방지
      const stripWidth = right(i) - left(i);
      const row = isFront ? i : STRIPS - 1 - i;
      ctx.drawImage(image, 0, row * rowHeight, image.width, rowHeight, left(i), top, stripWidth, stripHeight);
      const shade = isFront ? 0.34 * (1 - Math.cos(points[i].angle)) : 0.06 + 0.24 * Math.abs(Math.sin(points[i].angle));
      ctx.fillStyle = `rgba(${SHADE}, ${shade.toFixed(3)})`;
      ctx.fillRect(left(i), top, stripWidth, stripHeight);
    }
  };

  const strokeSides = (from, to) => {
    ctx.beginPath();
    for (let i = from; i <= to; i++) ctx.lineTo(left(i), y + points[i].y);
    ctx.moveTo(right(from), y + points[from].y);
    for (let i = from; i <= to; i++) ctx.lineTo(right(i), y + points[i].y);
    ctx.stroke();
  };

  const strokeAcross = (i) => {
    ctx.beginPath();
    ctx.moveTo(left(i), y + points[i].y);
    ctx.lineTo(right(i), y + points[i].y);
    ctx.stroke();
  };

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 아래에 깔린 종이에 지는 그림자
  if (fold > 0) {
    ctx.fillStyle = 'rgba(58, 32, 21, 0.16)';
    ctx.fillRect(left(fold) + 6, y + points[fold].y, right(fold) - left(fold), 12);
    drawFace(sheet.front, 0, fold);
    strokeSides(0, fold);
    strokeAcross(0);
  }
  drawFace(sheet.back, fold, STRIPS);
  strokeSides(fold, STRIPS);
  strokeAcross(fold);
  strokeAcross(STRIPS);
};

// 여러 장을 겹치는 순서에 맞게 그림. progresses[0]이 맨 위 장
export const drawStack = (ctx, sheets, progresses) => {
  const order = sheets.map((sheet, i) => ({ sheet, p: progresses[i] }));
  const HINGE_UP = 0.76; // 이보다 더 넘어간 장은 나중에 넘어온 장이 위에 옴
  const over = order.filter(({ p }) => p > HINGE_UP);
  const lastDone = over.findLastIndex(({ p }) => p >= 1); // 다 넘어간 장은 맨 위 한 장만 보임
  const under = order.filter(({ p }) => p <= HINGE_UP);
  const firstFlat = under.findIndex(({ p }) => p <= 0); // 아직 평평한 장도 맨 위 한 장만 보임
  over.slice(Math.max(0, lastDone)).forEach(({ sheet, p }) => drawSheet(ctx, sheet, p));
  (firstFlat < 0 ? under : under.slice(0, firstFlat + 1)).reverse().forEach(({ sheet, p }) => drawSheet(ctx, sheet, p));
};
