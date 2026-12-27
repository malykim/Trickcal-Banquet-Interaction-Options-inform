import { useEffect, useMemo, useRef, useState } from 'react';

// 모집 결과 카드가 도장처럼 한 장씩 찍히는 화면
const FIRST_DELAY = 0.7; // 흰 빛이 걷히기를 기다리는 시간 (초)
const NORMAL = { duration: 0.28, hit: 0.75, interval: 0.36 }; // hit: 카드가 바닥에 닿는 시점 (duration 비율)
const HIGH = { duration: 1.1, hit: 0.86, interval: 1.45 }; // 3성·엘다인: 크게 떠 있다가 찍힘
const COLUMN_GAP = 6; // 카드 사이 간격 (px)

const PARCHMENT_WIDTH = 'min(640px, 100vw - 12px, (100dvh - 90px) * 1.05)';
const TILTS = [-1.6, 1.2, -0.8, 1.8, -1.2, 1.4, -1.8, 0.9, -1, 1.6]; // 찍힌 카드의 기울기 (도)

const isHighGrade = ({ grade }) => grade === '엘다인' || grade === '3성';

// 카드마다 시작 시점과 끝나는 시점 계산
const getTimeline = (results) => {
  let start = FIRST_DELAY;
  return results.map((result) => {
    const high = isHighGrade(result);
    const { duration, hit, interval } = high ? HIGH : NORMAL;
    const item = { high, start, duration, hitAt: start + duration * hit, end: start + duration };
    start += interval;
    return item;
  });
};

// 찍히는 순간 카드 둘레로 퍼지는 선
const BURST_LINES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i + 0.5) * 2 * Math.PI / 14;
  const inner = 62;
  const outer = inner + 16 + (i % 3) * 7;
  return `M${Math.cos(angle) * inner} ${Math.sin(angle) * inner}L${Math.cos(angle) * outer} ${Math.sin(angle) * outer}`;
}).join('');

const SPARKLE_PATH = 'M0-10Q1.4-1.4 8 0Q1.4 1.4 0 10Q-1.4 1.4-8 0Q-1.4-1.4 0-10z';
const SPARKLES = [{ left: '-6%', top: '4%', size: 20 }, { left: '88%', top: '-5%', size: 24 }, { left: '92%', top: '70%', size: 18 }, { left: '-4%', top: '82%', size: 16 }];

const StampedCard = ({ tilt, timing, playing, children }) => {
  const { high, start, duration, hitAt } = timing;
  const afterHit = playing ? `${hitAt}s` : '0s';
  return (
    <div style={{ position: 'relative' }}>
      {high && <div className="stamp-rainbow" style={{ animationDelay: `${afterHit}, ${afterHit}` }} />}
      {playing && (
        <svg className="stamp-burst" viewBox="-100 -100 200 200" aria-hidden="true" style={{ animationDelay: `${hitAt}s` }} stroke={high ? '#f59e0b' : '#c79a55'} strokeWidth="5" strokeLinecap="round">
          <path d={BURST_LINES} />
        </svg>
      )}
      <div style={{ position: 'relative', height: '100%', transform: `rotate(${tilt}deg)`, '--stamp-hover': high ? 1.75 : 2, animation: playing ? `${high ? 'card-stamp-high' : 'card-stamp'} ${duration}s ${start}s both` : 'none' }}>
        {children}
      </div>
      {high && SPARKLES.map(({ left, top, size }, i) => (
        <svg key={i} className="stamp-sparkle" viewBox="-10 -10 20 20" aria-hidden="true" style={{ left, top, width: size, height: size, animationDelay: `${(playing ? hitAt : 0) + i * 0.25}s` }}>
          <path d={SPARKLE_PATH} fill="#fff" stroke="#f59e0b" strokeWidth="0.8" />
        </svg>
      ))}
    </div>
  );
};

// renderCard: 결과 카드 앞면을 그리는 함수, drawButtons: 1회·10회 모집 버튼, onClose: 원래 화면으로 돌아가기
const ResultScene = ({ results, renderCard, drawButtons, onClose }) => {
  const [playing, setPlaying] = useState(true); // 카드가 찍히는 중
  const panelRef = useRef(null);
  const timeline = useMemo(() => getTimeline(results), [results]);
  const columns = results.length === 1 ? 1 : 5;
  const gridWidth = `(${PARCHMENT_WIDTH}) * ${results.length === 1 ? 0.27 : 0.86}`;

  useEffect(() => {
    if (!playing) return undefined;
    const panel = panelRef.current;
    // 카드가 닿을 때마다 종이가 흔들림
    const shakes = timeline.map(({ high, hitAt }) => {
      const power = high ? 9 : 4;
      return panel.animate(
        [[0, 0], [0.4, 1], [-0.3, -0.6], [0.2, 0.3], [0, 0]].map(([x, y]) => ({ transform: `translate(${x * power}px, ${y * power}px)` })),
        { delay: hitAt * 1000, duration: high ? 340 : 200, easing: 'ease-out' },
      );
    });
    const timer = setTimeout(() => setPlaying(false), timeline.at(-1).end * 1000 + 450);
    return () => {
      clearTimeout(timer);
      shakes.forEach(shake => shake.cancel());
    };
  }, [playing, timeline]);

  // 찍히는 중에 누르면 한 번에 다 찍고, 다 찍힌 뒤에 누르면 돌아감
  const handleClick = () => {
    if (playing) setPlaying(false);
    else onClose();
  };

  return (
    <div onClick={handleClick} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', overflow: 'hidden', cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', background: 'linear-gradient(rgba(42, 21, 12, 0.35), rgba(42, 21, 12, 0.35)), center / cover url(/gacha/scene/desk.webp) #6b4226' }}>
      <div ref={panelRef} style={{ boxSizing: 'border-box', width: PARCHMENT_WIDTH, padding: `calc((${PARCHMENT_WIDTH}) * 0.06) 0 calc((${PARCHMENT_WIDTH}) * 0.085)`, display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'center / 100% 100% no-repeat url(/gacha/scene/parchment.webp)' }}>
        <h2 style={{ margin: `0 0 calc((${PARCHMENT_WIDTH}) * 0.035)`, padding: '0 12% 4px', borderBottom: '3px solid #c79a55', color: '#8a5a24', fontSize: `calc((${PARCHMENT_WIDTH}) * 0.05)`, fontWeight: 900 }}>모집 결과</h2>
        <div style={{ '--card-width': `calc((${gridWidth} - ${(columns - 1) * COLUMN_GAP}px) / ${columns} - 6px)`, isolation: 'isolate', display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: `${COLUMN_GAP + 4}px ${COLUMN_GAP}px`, width: `calc(${gridWidth})` }}>
          {results.map((result, idx) => (
            <StampedCard key={idx} tilt={TILTS[idx]} timing={timeline[idx]} playing={playing}>{renderCard(result)}</StampedCard>
          ))}
        </div>
      </div>
      {/* 카드가 다 찍히면 다시 모집 버튼 표시. 자리는 미리 잡아 화면이 밀리지 않게 함 */}
      <div style={{ display: 'grid', alignItems: 'center', justifyItems: 'center', width: `min(420px, ${PARCHMENT_WIDTH})` }}>
        <div onClick={e => e.stopPropagation()} style={{ gridArea: '1 / 1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', width: '100%', visibility: playing ? 'hidden' : 'visible' }}>{drawButtons}</div>
        {playing && <button style={{ gridArea: '1 / 1', padding: '6px 14px', border: 0, borderRadius: '999px', backgroundColor: 'rgba(0, 0, 0, 0.45)', color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>화면을 누르면 한 번에 찍기</button>}
      </div>
    </div>
  );
};

export default ResultScene;
