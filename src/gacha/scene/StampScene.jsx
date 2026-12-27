import { useEffect, useRef, useState } from 'react';
import { playReveal } from './reveal.js';

// 무대 좌표: 폭 600 × 높이 700. 그림 위치와 크기는 모두 이 단위로 적고 %로 바꿔 배치
const STAGE = { width: 600, height: 700 };
const FOOTER_SPACE = 64; // 하단 고지문구 자리 (px)

const DESK = '/gacha/scene/desk.webp';
const INK = { src: '/gacha/scene/ink.webp', x: 400, y: -120, width: 200, height: 260 };
const PAD = { src: '/gacha/scene/pad.webp', x: 430, y: 344, width: 180, height: 100 };
const SEAL = { src: '/gacha/scene/seal.webp', x: 435, y: 167, width: 170, height: 240 };
const MARK = { src: '/gacha/scene/mark.webp', x: 258.5, y: 456.5, width: 150, height: 130 };
const getPaper = (count) => ({ src: `/gacha/scene/paper-${count}.webp`, x: 30, y: 50, width: 450, height: 640 });
const PAGE = '/gacha/scene/page.webp'; // 계획서 뒷장
const SLOT = { x: 281, y: 454, width: 126, height: 126 }; // 계획서의 도장란
const SHADOW = { x: 458, y: 360, width: 124, height: 38 }; // 옥새 밑 그림자

const STAMP_POS = { x: -177, y: 172 }; // 인주 위 옥새가 도장란에 찍히는 위치까지의 거리
const LIFT = 45; // 들었을 때 뜨는 높이
const DROP_RANGE = 100; // 찍히는 위치에서 이만큼 가까이 놓으면 찍힘

const SCENE_IMAGES = [DESK, INK.src, PAD.src, SEAL.src, MARK.src, getPaper(1).src, getPaper(10).src, PAGE, '/gacha/scene/parchment.webp'];

const placeStyle = ({ x, y, width, height }) => ({
  position: 'absolute',
  left: `${x / STAGE.width * 100}%`,
  top: `${y / STAGE.height * 100}%`,
  width: `${width / STAGE.width * 100}%`,
  height: `${height / STAGE.height * 100}%`,
});

// 무대 단위 이동을 그림 크기 기준 %로 바꿈 (화면 크기가 바뀌어도 위치 유지)
const moveTo = (box, x, y, rest = '') => `translate(${x / box.width * 100}%, ${y / box.height * 100}%) ${rest}`;

const Sprite = ({ image }) => <img src={image.src} alt="" draggable={false} style={{ ...placeStyle(image), pointerEvents: 'none' }} />;

const loadImage = (src) => {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
};

// 광채 등급: 뽑은 사도 중 가장 높은 성급 (엘다인은 3성과 같음)
const getLightTier = (results) => Math.max(...results.map(({ grade }) => ({ '1성': 1, '2성': 2 }[grade] || 3)));

// 계획서에 옥새를 끌어다 찍고 등급별 빛이 나는 연출
// results: 모집 결과(1명 또는 10명), onDone: 화면이 흰 빛으로 덮이면 호출
const StampScene = ({ results, onDone }) => {
  const count = results.length;
  const [ready, setReady] = useState(false); // 그림이 모두 준비됨
  const [phase, setPhase] = useState('idle'); // idle: 대기, drag: 끄는 중, stamp: 찍는 중
  const [stamped, setStamped] = useState(false);
  const stageRef = useRef(null);
  const sealRef = useRef(null);
  const shadowRef = useRef(null);
  const burstRef = useRef(null);
  const canvasRef = useRef(null);
  const imagesRef = useRef({}); // { 주소: 그림 }. 불러온 그림만 들어 있음
  const mountedRef = useRef(false); // 건너뛰기로 화면이 사라졌는지 확인
  const dragRef = useRef(null); // { pointerId, startX, startY, x, y }

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    // 일부 그림을 못 불러와도 모집은 진행되도록 실패를 무시
    Promise.allSettled(SCENE_IMAGES.map(loadImage)).then((loaded) => {
      if (!active) return;
      imagesRef.current = Object.fromEntries(SCENE_IMAGES.map((src, i) => [src, loaded[i].value]));
      setReady(true);
    });
    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, []);

  // 옥새와 그림자를 옮김. lift: 0(바닥) ~ 1(들림)
  const animateSeal = (from, to, options) => {
    const seal = ({ x, y, lift, tilt = 0 }) => ({ transform: moveTo(SEAL, x, y - lift * LIFT, `rotate(${tilt}deg)`) });
    const shadow = ({ x, y, lift }) => ({ transform: moveTo(SHADOW, x, y), opacity: lift });
    const timing = { fill: 'forwards', ...options };
    shadowRef.current.animate([shadow(from), shadow(to)], timing);
    return sealRef.current.animate([seal(from), seal(to)], timing).finished;
  };

  const DRAG_POSE = { lift: 1, tilt: -7 };
  const HOME = { x: 0, y: 0, lift: 0 };

  const stamp = async (from) => {
    setPhase('stamp');
    try {
      const target = { ...STAMP_POS, lift: 1.6 };
      await animateSeal(from, target, { duration: 260, easing: 'ease-out' });
      await animateSeal(target, { ...STAMP_POS, lift: 0 }, { duration: 110, easing: 'cubic-bezier(0.6, 0, 1, 1)' });
      setStamped(true);
      burstRef.current.animate([{ opacity: 1, transform: 'scale(0.8)' }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 380, easing: 'ease-out' });
      await stageRef.current.animate(
        [0, 9, -6, 3, 0].map(y => ({ transform: `translateY(${y}px)` })),
        { duration: 300, easing: 'ease-out' },
      ).finished;
      await animateSeal({ ...STAMP_POS, lift: 0 }, { ...STAMP_POS, lift: 1 }, { duration: 200, delay: 120, easing: 'ease-out' });
      await animateSeal({ ...STAMP_POS, lift: 1 }, HOME, { duration: 380, easing: 'ease-in-out' });
      await stageRef.current.animate([{}, {}], { duration: 300 }).finished; // 찍힌 도장을 보여주는 시간
      const withImage = (box) => ({ ...box, img: imagesRef.current[box.src] });
      await playReveal({
        canvas: canvasRef.current,
        stage: stageRef.current,
        images: { paper: withImage(getPaper(count)), mark: withImage(MARK), page: imagesRef.current[PAGE] },
        tier: getLightTier(results),
        pageCount: count === 1 ? 4 : 7,
      });
    } catch (err) {
      if (mountedRef.current) console.error(err); // 연출이 실패해도 모집 결과는 보여줌
    }
    if (mountedRef.current) onDone();
  };

  const handlePointerDown = (e) => {
    if (phase !== 'idle' || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: 0, y: 0 };
    setPhase('drag');
    animateSeal(HOME, { x: 0, y: 0, ...DRAG_POSE }, { duration: 0 });
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;
    const scale = STAGE.width / stageRef.current.clientWidth;
    const from = { x: drag.x, y: drag.y, ...DRAG_POSE };
    drag.x = (e.clientX - drag.startX) * scale;
    drag.y = (e.clientY - drag.startY) * scale;
    animateSeal(from, { x: drag.x, y: drag.y, ...DRAG_POSE }, { duration: 0 });
  };

  const handlePointerEnd = async (e) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    const from = { x: drag.x, y: drag.y, ...DRAG_POSE };
    if (e.type === 'pointerup' && Math.hypot(drag.x - STAMP_POS.x, drag.y - STAMP_POS.y) <= DROP_RANGE) {
      stamp(from);
      return;
    }
    // 빗나감: 인주로 돌아감
    try {
      await animateSeal(from, HOME, { duration: 260, easing: 'ease-out' });
      setPhase('idle');
    } catch { /* 연출 도중 화면이 사라짐 */ }
  };

  return (
    <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', backgroundColor: '#8a5532', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `radial-gradient(circle, transparent 40%, rgba(42, 21, 12, 0.45)), center / cover url(${DESK})`, opacity: ready ? 1 : 0, transition: 'opacity 0.25s' }}>
        <div ref={stageRef} style={{ position: 'relative', flexShrink: 0, width: `min(100vw, calc((100dvh - ${FOOTER_SPACE}px) * ${STAGE.width / STAGE.height}))`, aspectRatio: `${STAGE.width} / ${STAGE.height}` }}>
          <Sprite image={INK} />
          <Sprite image={getPaper(count)} />
          <Sprite image={PAD} />
          {stamped && <Sprite image={MARK} />}
          {/* 도장란을 눌러도 찍힘 (키보드 포함) */}
          <button onClick={() => stamp(HOME)} disabled={!ready || phase !== 'idle'} aria-label="도장 찍기" style={{ ...placeStyle(SLOT), padding: 0, border: 0, borderRadius: '8px', background: 'none', cursor: 'pointer' }} />
          {ready && phase === 'idle' && (
            <svg className="stamp-hint" viewBox={`0 0 ${STAGE.width} ${STAGE.height}`} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M470 446Q440 502 396 516" strokeDasharray="2 16" />
              <path d="M408 496L388 518L417 526" />
            </svg>
          )}
          <div ref={shadowRef} style={{ ...placeStyle(SHADOW), borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(42, 21, 12, 0.6), transparent)', opacity: 0, pointerEvents: 'none' }} />
          {/* 찍는 순간 퍼지는 선 */}
          <svg ref={burstRef} viewBox="-150 -60 300 160" aria-hidden="true" style={{ ...placeStyle({ x: 193, y: 484, width: 300, height: 160 }), transformOrigin: '50% 37.5%', opacity: 0, pointerEvents: 'none' }} stroke="#fff" strokeWidth="7" strokeLinecap="round">
            <path d="M-78 34L-106 62M-52 44L-68 84M-26 50L-32 78M0 52V92M26 50L32 78M52 44L68 84M78 34L106 62M-86 12L-126 20M86 12L126 20M-86 -14L-116 -20M86 -14L116 -20" />
          </svg>
          <div ref={sealRef} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerEnd} onPointerCancel={handlePointerEnd} style={{ ...placeStyle(SEAL), transformOrigin: '50% 90%', touchAction: 'none', cursor: phase === 'drag' ? 'grabbing' : 'grab', pointerEvents: ready && phase !== 'stamp' ? 'auto' : 'none' }}>
            <img src={SEAL.src} alt="" draggable={false} style={{ width: '100%', height: '100%', pointerEvents: 'none' }} />
          </div>
        </div>
      </div>
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
    </div>
  );
};

export default StampScene;
