import { useState, useEffect, useCallback } from 'react';
import { fetchApostles } from './apostles.js';
import { drawOnce, drawTen } from './gacha.js';

const COST_PER_DRAW = 100; // 1회 모집 비용 (엘리프)
const FALLBACK_IMG = '/daesin.webp'; // 사도 이미지 없을 때 대체 이미지

const GRADE_STYLES = {
  '엘다인': { label: '★★★', rainbow: true },
  '3성': { label: '★★★', color: '#b45309' },
  '2성': { label: '★★', color: '#1d4ed8' },
  '1성': { label: '★', color: '#4b5563' },
};
const GRADES = Object.keys(GRADE_STYLES);
const EMPTY_COUNTS = Object.fromEntries(GRADES.map(grade => [grade, 0]));

const RAINBOW = 'linear-gradient(90deg, #ffadad, #ffd6a5, #fdffb6, #caffbf, #9bf6ff, #a0c4ff, #bdb2ff, #ffc6ff)';

// 성격별 카드 색 (테두리는 공략집 성격 색과 같음)
const TYPE_STYLES = {
  '냉정': { border: '#2563eb', background: '#dbeafe' },
  '광기': { border: '#dc2626', background: '#fee2e2' },
  '활발': { border: '#eab308', background: '#fef9c3' },
  '우울': { border: '#9333ea', background: '#f3e8ff' },
  '순수': { border: '#16a34a', background: '#dcfce7' },
  '공명': { border: RAINBOW, background: '#fff' },
};
const DEFAULT_TYPE_STYLE = { border: '#78716c', background: '#f5f5f4' }; // 성격 빈칸·오타

// 엘다인 별: 공략집 공명 색과 같은 무지개빛. 밝은 배경에서도 보이도록 얇은 테두리 추가
const RAINBOW_TEXT_STYLE = {
  display: 'inline-block',
  color: 'transparent',
  backgroundImage: RAINBOW,
  backgroundClip: 'text',
  WebkitBackgroundClip: 'text',
  filter: 'drop-shadow(0 0 0.5px #6b21a8) drop-shadow(0 0 0.5px #6b21a8)',
};

// 이미지 로드 실패 시 대체 이미지로 1회만 교체 (대체 이미지도 실패하면 반복하지 않음)
const handleImgError = (e) => {
  if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG;
};

const PANEL_STYLE = { backgroundColor: '#fff', border: '3px solid #000', borderRadius: '12px', boxShadow: '4px 4px 0 0 #000', padding: '12px' };
const BUTTON_STYLE = { padding: '12px', border: '3px solid #000', borderRadius: '10px', fontSize: '16px', fontWeight: 800, color: '#000', cursor: 'pointer' };
const DRAW_BUTTON_STYLE = { ...BUTTON_STYLE, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' };
const RESULT_GRID_STYLE = { gridArea: '1 / 1', display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '6px' };

const GradeLabel = ({ grade }) => {
  const { label, color, rainbow } = GRADE_STYLES[grade];
  return <span title={grade} style={rainbow ? RAINBOW_TEXT_STYLE : { color }}>{label}</span>;
};

// 티켓 그림. count장을 조금씩 어긋나게 겹침
const TicketIcon = ({ count }) => (
  <span style={{ position: 'relative', width: `${32 + (count - 1) * 7}px`, height: '32px', flexShrink: 0 }}>
    {Array.from({ length: count }, (_, i) => (
      <img key={i} src="/gacha/ticket.webp" alt="" style={{ position: 'absolute', left: `${i * 7}px`, top: `${(i - (count - 1) / 2) * 4}px`, width: '32px', height: '32px' }} />
    ))}
  </span>
);

// 무지개 테두리는 border-color로 못 칠해서 바깥 배경 + 안쪽 여백으로 표현
const ResultCard = ({ name, grade, type }) => {
  const { border, background } = TYPE_STYLES[type] || DEFAULT_TYPE_STYLE;
  return (
    <div style={{ display: 'grid', height: '100%', boxSizing: 'border-box', padding: '3px', borderRadius: '8px', background: border }}>
      <div style={{ minWidth: 0, borderRadius: '5px', backgroundColor: background, padding: '4px', textAlign: 'center' }}>
        <img key={name} src={`/images/${name}.webp`} alt="" onError={handleImgError} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '4px', display: 'block' }} />
        <div style={{ fontSize: '12px', fontWeight: 800, marginTop: '4px' }}><GradeLabel grade={grade} /></div>
        <div style={{ fontSize: '12px', fontWeight: 600, lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{name}</div>
      </div>
    </div>
  );
};

function GachaApp() {
  const [pool, setPool] = useState(null); // { 등급: [{ name, type }, ...] }
  const [loadError, setLoadError] = useState(false);
  const [results, setResults] = useState([]); // 마지막 모집 결과
  const [counts, setCounts] = useState(EMPTY_COUNTS); // 등급별 누적 개수

  // 상태 변경은 모두 비동기 콜백 안에서만 (effect 안 동기 setState 방지)
  const loadPool = useCallback(() => {
    fetchApostles().then(setPool).catch((err) => {
      console.error(err);
      setLoadError(true);
    });
  }, []);

  useEffect(() => { loadPool(); }, [loadPool]);

  const handleRetry = () => {
    setLoadError(false);
    loadPool();
  };

  const handleDraw = (drawn) => {
    setResults(drawn);
    setCounts(prev => {
      const next = { ...prev };
      drawn.forEach(({ grade }) => { next[grade] += 1; });
      return next;
    });
  };

  const handleReset = () => {
    setResults([]);
    setCounts(EMPTY_COUNTS);
  };

  const total = GRADES.reduce((sum, grade) => sum + counts[grade], 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', backgroundColor: '#e5e7eb', color: '#000' }}>
      <header style={{ padding: '14px', backgroundColor: '#f59e0b', borderBottom: '4px solid #000', color: '#fff', textAlign: 'center', flexShrink: 0 }}>
        <h1 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>트릭컬 모집 시뮬레이터</h1>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {loadError ? (
            <div style={{ ...PANEL_STYLE, textAlign: 'center', fontWeight: 600 }}>
              <p style={{ margin: '8px 0 12px' }}>사도 목록을 불러오지 못했습니다.</p>
              <button onClick={handleRetry} style={{ ...BUTTON_STYLE, backgroundColor: '#fff' }}>다시 시도</button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <button onClick={() => handleDraw([drawOnce(pool)])} disabled={!pool} style={{ ...DRAW_BUTTON_STYLE, backgroundColor: '#fff', opacity: pool ? 1 : 0.5 }}><TicketIcon count={1} />{pool ? '1회 모집' : '불러오는 중...'}</button>
              <button onClick={() => handleDraw(drawTen(pool))} disabled={!pool} style={{ ...DRAW_BUTTON_STYLE, backgroundColor: '#fde047', opacity: pool ? 1 : 0.5 }}><TicketIcon count={3} />{pool ? '10회 모집' : '불러오는 중...'}</button>
            </div>
          )}

          {/* 모집 결과 */}
          <section style={{ ...PANEL_STYLE, display: 'grid', alignItems: 'center' }}>
            {/* 결과 수와 관계없이 칸 높이를 카드 2줄로 유지하는 보이지 않는 카드 */}
            <div aria-hidden="true" style={{ ...RESULT_GRID_STYLE, visibility: 'hidden' }}>
              {[0, 1].map(row => <div key={row} style={{ gridColumn: 1 }}><ResultCard name="네르" grade="3성" /></div>)}
            </div>
            {results.length === 0 ? (
              <p style={{ gridArea: '1 / 1', margin: 0, textAlign: 'center', color: '#6b7280', fontWeight: 600 }}>모집 버튼을 눌러 주세요.</p>
            ) : (
              <div style={RESULT_GRID_STYLE}>
                {results.map((result, idx) => (
                  <div key={idx} style={results.length === 1 ? { gridColumn: 3 } : undefined}><ResultCard {...result} /></div>
                ))}
              </div>
            )}
          </section>

          {/* 누적 통계 */}
          <section style={PANEL_STYLE}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>
              <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                총 {total.toLocaleString()}회 · {(total * COST_PER_DRAW).toLocaleString()}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}><img src="/gacha/eleaf.webp" alt="" style={{ width: '20px', height: '20px' }} />엘리프</span>
              </span>
              <button onClick={handleReset} disabled={total === 0} style={{ ...BUTTON_STYLE, padding: '6px 12px', fontSize: '13px', borderWidth: '2px', borderRadius: '8px', backgroundColor: '#fff', opacity: total === 0 ? 0.5 : 1 }}>초기화</button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', fontWeight: 600 }}>
              <tbody>
                {GRADES.map(grade => (
                  <tr key={grade} style={{ borderTop: '1px solid #d1d5db' }}>
                    <th scope="row" style={{ padding: '6px 0', textAlign: 'left' }}><GradeLabel grade={grade} /></th>
                    <td style={{ textAlign: 'right' }}>{counts[grade].toLocaleString()}명</td>
                    <td style={{ textAlign: 'right', width: '35%' }}>{total ? (counts[grade] / total * 100).toFixed(2) : '0.00'}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </main>

      <footer style={{ padding: '6px 12px', borderTop: '2px solid #000', backgroundColor: '#f3f4f6', color: '#6b7280', fontSize: '11px', textAlign: 'center', wordBreak: 'keep-all', flexShrink: 0 }}>
        본 사이트는 수익이 없는 팬 메이드 2차 창작 사이트로, <span style={{ whiteSpace: 'nowrap' }}>(주)에피드게임즈</span>와 관련이 없습니다.<br />
        사용된 모든 데이터의 저작권은 <span style={{ whiteSpace: 'nowrap' }}>(주)에피드게임즈</span>에 있습니다.
      </footer>
    </div>
  );
}

export default GachaApp;
