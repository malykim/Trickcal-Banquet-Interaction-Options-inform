import { useState, useEffect, useCallback } from 'react';
import { fetchApostles } from './apostles.js';
import { drawOnce, drawTen } from './gacha.js';

const COST_PER_DRAW = 100; // 1회 모집 비용 (엘리프)
const FALLBACK_IMG = '/daesin.webp'; // 사도 이미지 없을 때 대체 이미지

const GRADE_STYLES = {
  '엘다인': { label: '엘다인', color: '#be185d', background: '#fce7f3' },
  '3성': { label: '★★★', color: '#b45309', background: '#fef3c7' },
  '2성': { label: '★★', color: '#1d4ed8', background: '#dbeafe' },
  '1성': { label: '★', color: '#4b5563', background: '#f3f4f6' },
};
const GRADES = Object.keys(GRADE_STYLES);
const EMPTY_COUNTS = Object.fromEntries(GRADES.map(grade => [grade, 0]));

// 이미지 로드 실패 시 대체 이미지로 1회만 교체 (대체 이미지도 실패하면 반복하지 않음)
const handleImgError = (e) => {
  if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG;
};

const PANEL_STYLE = { backgroundColor: '#fff', border: '3px solid #000', borderRadius: '12px', boxShadow: '4px 4px 0 0 #000', padding: '12px' };
const BUTTON_STYLE = { padding: '12px', border: '3px solid #000', borderRadius: '10px', fontSize: '16px', fontWeight: 800, color: '#000', cursor: 'pointer' };

function GachaApp() {
  const [pool, setPool] = useState(null); // { 등급: [사도명, ...] }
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
              <button onClick={() => handleDraw([drawOnce(pool)])} disabled={!pool} style={{ ...BUTTON_STYLE, backgroundColor: '#fff', opacity: pool ? 1 : 0.5 }}>{pool ? '1회 모집' : '불러오는 중...'}</button>
              <button onClick={() => handleDraw(drawTen(pool))} disabled={!pool} style={{ ...BUTTON_STYLE, backgroundColor: '#fde047', opacity: pool ? 1 : 0.5 }}>{pool ? '10회 모집' : '불러오는 중...'}</button>
            </div>
          )}

          {/* 모집 결과 */}
          <section style={{ ...PANEL_STYLE, minHeight: '220px' }}>
            {results.length === 0 ? (
              <p style={{ margin: 0, lineHeight: '220px', textAlign: 'center', color: '#6b7280', fontWeight: 600 }}>모집 버튼을 눌러 주세요.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '6px' }}>
                {results.map(({ name, grade }, idx) => {
                  const { label, color, background } = GRADE_STYLES[grade];
                  return (
                    <div key={idx} style={{ border: `3px solid ${color}`, borderRadius: '8px', backgroundColor: background, padding: '4px', textAlign: 'center' }}>
                      <img key={name} src={`/images/${name}.webp`} alt="" onError={handleImgError} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '4px', display: 'block' }} />
                      <div style={{ color, fontSize: '12px', fontWeight: 800, marginTop: '4px' }}>{label}</div>
                      <div style={{ fontSize: '12px', fontWeight: 600, lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{name}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 누적 통계 */}
          <section style={PANEL_STYLE}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px', fontSize: '14px', fontWeight: 600 }}>
              <span>총 {total.toLocaleString()}회 · {(total * COST_PER_DRAW).toLocaleString()} 엘리프</span>
              <button onClick={handleReset} disabled={total === 0} style={{ ...BUTTON_STYLE, padding: '6px 12px', fontSize: '13px', borderWidth: '2px', borderRadius: '8px', backgroundColor: '#fff', opacity: total === 0 ? 0.5 : 1 }}>초기화</button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', fontWeight: 600 }}>
              <tbody>
                {GRADES.map(grade => (
                  <tr key={grade} style={{ borderTop: '1px solid #d1d5db' }}>
                    <th scope="row" style={{ padding: '6px 0', textAlign: 'left', color: GRADE_STYLES[grade].color }}>{GRADE_STYLES[grade].label}</th>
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
