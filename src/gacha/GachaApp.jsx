import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { fetchApostles } from './apostles.js';
import { drawOnce, drawTen } from './gacha.js';
import { addToRecord, loadRecord, saveRecord } from './record.js';
import ResultScene from './scene/ResultScene.jsx';
import StampScene from './scene/StampScene.jsx';

const COST_PER_DRAW = 100; // 1회 모집 비용 (엘리프)
const FLIP_DURATION = 0.4; // 카드 1장 뒤집는 시간 (초)
const FLIP_START = 0.2; // 첫 카드 뒤집기 전 대기 (초)
const FLIP_INTERVAL = 0.15; // 카드 사이 간격 (초)
const SCENE_SETTING_KEY = 'gacha-scene'; // 연출 켜기/끄기 저장 이름
const FALLBACK_IMG = '/daesin.webp'; // 사도 이미지 없을 때 대체 이미지

const GRADE_STYLES = {
  '엘다인': { image: '/gacha/eldain-stars.webp' }, // 무지개 별. 브라우저 강제 다크모드에서 색이 안 바뀌도록 이미지 사용
  '3성': { label: '★★★', color: '#b45309' },
  '2성': { label: '★★', color: '#1d4ed8' },
  '1성': { label: '★', color: '#4b5563' },
};
const GRADES = Object.keys(GRADE_STYLES);

// 성격별 카드 색 (테두리는 공략집 성격 색과 같음)
const TYPE_STYLES = {
  '냉정': { border: '#2563eb', background: '#dbeafe' },
  '광기': { border: '#dc2626', background: '#fee2e2' },
  '활발': { border: '#eab308', background: '#fef9c3' },
  '우울': { border: '#9333ea', background: '#f3e8ff' },
  '순수': { border: '#16a34a', background: '#dcfce7' },
  '공명': { border: 'center / 100% 100% url(/gacha/rainbow.webp)', background: '#fff' },
};
const DEFAULT_TYPE_STYLE = { border: '#78716c', background: '#f5f5f4' }; // 성격 빈칸·오타

// 이미지 로드 실패 시 대체 이미지로 1회만 교체 (대체 이미지도 실패하면 반복하지 않음)
const handleImgError = (e) => {
  if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG;
};

// 저장이 막혔거나 저장된 값이 없으면 연출 켜짐
const loadSceneSetting = () => {
  try {
    return localStorage.getItem(SCENE_SETTING_KEY) !== 'off';
  } catch {
    return true;
  }
};

const PANEL_STYLE = { backgroundColor: '#fff', border: '3px solid #000', borderRadius: '12px', boxShadow: '4px 4px 0 0 #000', padding: '12px' };
const BUTTON_STYLE = { padding: '12px', border: '3px solid #000', borderRadius: '10px', fontSize: '16px', fontWeight: 800, color: '#000', cursor: 'pointer' };
const DRAW_BUTTON_STYLE = { ...BUTTON_STYLE, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', whiteSpace: 'nowrap' };
const RESULT_GRID_STYLE = { gridArea: '1 / 1', display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '6px' };
const COUNT_BADGE_STYLE = { position: 'absolute', top: '6px', right: '6px', padding: '1px 5px', borderRadius: '6px', backgroundColor: '#000', color: '#fff', fontSize: '11px', fontWeight: 800 };

const GradeLabel = ({ grade }) => {
  const { label, color, image } = GRADE_STYLES[grade];
  if (image) return <img src={image} alt={grade} style={{ height: '1.1em', aspectRatio: '3', verticalAlign: '-0.15em', colorScheme: 'only light' }} />;
  return <span style={{ color }}>{label}</span>;
};

// 티켓 그림. count장을 조금씩 어긋나게 겹침
const TicketIcon = ({ count }) => (
  <span style={{ position: 'relative', width: `${32 + (count - 1) * 7}px`, height: '32px', flexShrink: 0 }}>
    {Array.from({ length: count }, (_, i) => (
      <img key={i} src="/gacha/ticket.webp" alt="" style={{ position: 'absolute', left: `${i * 7}px`, top: `${(i - (count - 1) / 2) * 4}px`, width: '32px', height: '32px' }} />
    ))}
  </span>
);

// 줄바꿈 가능한 위치(괄호 앞, 마지막 띄어쓰기)에서만 이름을 나눔
const splitName = (name) => {
  const paren = name.match(/^(.+)(\(.+\))$/);
  if (paren) return [paren[1], paren[2]];
  const space = name.lastIndexOf(' ');
  return space > 0 ? [name.slice(0, space), ' ', name.slice(space + 1)] : [name];
};

// 이름 글자 크기: 기본 12px, 좁은 화면에서 가장 긴 조각이 카드 폭을 넘으면 축소
const getNameFontSize = (parts) => {
  const units = Math.max(...parts.map(part => [...part].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 1 : 0.5), 0)));
  return `min(12px, calc(var(--card-width, 20vw - 24px) / ${units * 0.87}))`; // 20vw - 24px: 화면이 좁을 때 카드 안쪽 폭 (연출 화면은 --card-width로 지정), 0.87: 한글 1자 폭(em)
};

// 무지개 테두리는 border-color로 못 칠해서 바깥 배경 + 안쪽 여백으로 표현
const CardFront = ({ name, grade, type }) => {
  const { border, background } = TYPE_STYLES[type] || DEFAULT_TYPE_STYLE;
  const nameParts = splitName(name);
  return (
    <div style={{ display: 'grid', height: '100%', boxSizing: 'border-box', padding: '3px', borderRadius: '8px', background: border }}>
      <div style={{ minWidth: 0, borderRadius: '5px', backgroundColor: background, padding: '4px 0', textAlign: 'center' }}>
        <img src={`/images/${name}.webp`} alt="" onError={handleImgError} style={{ width: 'calc(100% - 8px)', aspectRatio: '1', objectFit: 'cover', borderRadius: '4px', display: 'block', margin: '0 auto' }} />
        <div style={{ fontSize: '12px', fontWeight: 800, marginTop: '4px' }}><GradeLabel grade={grade} /></div>
        <div className="apostle-name" style={{ display: 'grid', alignItems: 'center', fontSize: getNameFontSize(nameParts), fontWeight: 600, lineHeight: 1.3 }}>
          <div>{nameParts.map((part, idx) => (part === ' ' ? part : <span key={idx} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>{part}</span>))}</div>
        </div>
      </div>
    </div>
  );
};

const CARD_FACE_STYLE = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };

// flipDelay: 뒤집기 시작 시점(초). null이면 앞면 고정
const ResultCard = ({ result, flipDelay, onFlipEnd }) => (
  <div style={{ height: '100%', perspective: '600px' }}>
    <div onAnimationEnd={onFlipEnd} style={{ position: 'relative', height: '100%', transformStyle: 'preserve-3d', animation: flipDelay === null ? 'none' : `card-flip ${FLIP_DURATION}s ease-in-out ${flipDelay}s both` }}>
      <div style={{ ...CARD_FACE_STYLE, height: '100%' }}><CardFront {...result} /></div>
      {flipDelay !== null && (
        <div style={{ ...CARD_FACE_STYLE, position: 'absolute', inset: 0, transform: 'rotateY(180deg)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', border: '3px solid #b45309', borderRadius: '8px', backgroundColor: '#f59e0b' }}>
          <img src="/gacha/ticket.webp" alt="" style={{ width: '80%' }} />
        </div>
      )}
    </div>
  </div>
);

// 사도별 뽑은 횟수 팝업. 닫기 버튼, 바깥 누르기, ESC로 닫힘
const DrawnDialog = ({ apostles, onClose }) => {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  const close = () => dialogRef.current.close();

  return (
    <dialog ref={dialogRef} aria-labelledby="drawn-title" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close(); }} style={{ ...PANEL_STYLE, boxSizing: 'border-box', width: 'calc(100% - 32px)', maxWidth: '640px', padding: 0, color: '#000', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '80dvh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderBottom: '2px solid #000', flexShrink: 0 }}>
          <h2 id="drawn-title" style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>뽑은 사도 {apostles.length}명</h2>
          <button onClick={close} aria-label="닫기" style={{ ...BUTTON_STYLE, display: 'flex', padding: '6px', borderWidth: '2px', borderRadius: '8px', backgroundColor: '#fff' }}><X size={18} /></button>
        </div>
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', padding: '12px' }}>
          <div style={RESULT_GRID_STYLE}>
            {apostles.map(({ count, ...apostle }) => (
              <div key={apostle.name} style={{ position: 'relative' }}>
                <CardFront {...apostle} />
                <span style={COUNT_BADGE_STYLE}>×{count.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
};

function GachaApp() {
  const [pool, setPool] = useState(null); // { 등급: [{ name, type }, ...] }
  const [loadError, setLoadError] = useState(false);
  const [results, setResults] = useState([]); // 마지막 모집 결과
  const [drawId, setDrawId] = useState(0); // 모집할 때마다 카드를 새로 그려 연출 재시작
  const [revealed, setRevealed] = useState(true); // 모든 카드 공개 여부
  const [record, setRecord] = useState(() => loadRecord(GRADES)); // 사도별 뽑은 횟수 (공개 전 결과 포함)
  const [showDrawn, setShowDrawn] = useState(false); // 뽑은 사도 팝업 표시
  const [sceneOn, setSceneOn] = useState(loadSceneSetting); // 모집 연출 켜기/끄기
  const [sceneFlash, setSceneFlash] = useState(false); // 연출의 흰 빛이 걷히는 중
  const [scene, setScene] = useState(null); // 진행 중인 연출: { step: 'stamp'(도장 찍기) | 'result'(카드 찍기), results }

  // 상태 변경은 모두 비동기 콜백 안에서만 (effect 안 동기 setState 방지)
  const loadPool = useCallback(() => {
    fetchApostles().then(setPool).catch((err) => {
      console.error(err);
      setLoadError(true);
    });
  }, []);

  useEffect(() => { loadPool(); }, [loadPool]);

  useEffect(() => { saveRecord(record); }, [record]);

  const handleRetry = () => {
    setLoadError(false);
    loadPool();
  };

  const reveal = () => setRevealed(true);

  // 뒤집히는 중에 화면 아무 곳이나 누르면 남은 카드를 모두 공개 (공략집 이동 버튼 제외)
  // capture 단계에서 막아 모집·초기화 버튼도 이때는 공개만 함
  const handleClickCapture = (e) => {
    if (revealed || e.target.closest('a')) return;
    e.stopPropagation();
    reveal();
  };

  const handleDraw = (drawFn) => {
    const drawn = drawFn(pool);
    if (sceneOn) setScene({ step: 'stamp', results: drawn });
    else showResults(drawn, false);
  };

  // 흰 빛으로 덮임 → 카드 찍기 화면. 결과는 여기서 기록해 도중에 나가도 남음
  const handleStampDone = () => {
    showResults(scene.results, true);
    setSceneFlash(true);
    setScene({ ...scene, step: 'result' });
  };

  const handleSkip = () => {
    showResults(scene.results, true);
    setScene(null);
  };

  const handleSceneToggle = () => {
    const next = !sceneOn;
    setSceneOn(next);
    try {
      localStorage.setItem(SCENE_SETTING_KEY, next ? 'on' : 'off');
    } catch (err) {
      console.warn('연출 설정 저장 실패', err);
    }
  };

  // isRevealed: 카드를 뒤집지 않고 바로 공개할지
  const showResults = (drawn, isRevealed) => {
    setResults(drawn);
    setDrawId(id => id + 1);
    setRevealed(isRevealed);
    setRecord(prev => addToRecord(prev, drawn));
  };

  const handleReset = () => {
    setResults([]);
    setRevealed(true);
    setRecord({});
  };

  // 결과가 미리 보이지 않도록 공개가 끝나기 전에는 이번 모집을 통계에서 뺌
  const shownRecord = revealed ? record : addToRecord(record, results, -1);
  // 등급 → 많이 뽑은 순 → 가나다
  const drawnApostles = Object.entries(shownRecord)
    .map(([name, item]) => ({ name, ...item }))
    .sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  const shownCounts = Object.fromEntries(GRADES.map(grade => [grade, 0]));
  drawnApostles.forEach(({ grade, count }) => { shownCounts[grade] += count; });
  const total = GRADES.reduce((sum, grade) => sum + shownCounts[grade], 0);

  // 메인 화면과 모집 결과 연출 화면에서 같이 씀
  const drawButtons = (
    <>
      <button onClick={() => handleDraw(p => [drawOnce(p)])} disabled={!pool} style={{ ...DRAW_BUTTON_STYLE, backgroundColor: '#fff', opacity: pool ? 1 : 0.5 }}><TicketIcon count={1} />{pool ? '1회 모집' : '불러오는 중...'}</button>
      <button onClick={() => handleDraw(drawTen)} disabled={!pool} style={{ ...DRAW_BUTTON_STYLE, backgroundColor: '#fde047', opacity: pool ? 1 : 0.5 }}><TicketIcon count={3} />{pool ? '10회 모집' : '불러오는 중...'}</button>
    </>
  );

  return (
    // cursor: 아이폰 사파리는 pointer가 아닌 빈 공간의 터치를 클릭으로 전달하지 않음
    <div onClickCapture={handleClickCapture} style={{ cursor: revealed ? 'auto' : 'pointer', display: 'flex', flexDirection: 'column', height: '100dvh', backgroundColor: '#e5e7eb', color: '#000' }}>
      <header style={{ display: scene ? 'none' : 'block', position: 'relative', padding: '14px', backgroundColor: '#f59e0b', borderBottom: '4px solid #000', color: '#fff', textAlign: 'center', flexShrink: 0 }}>
        <a href="/" title="연회장 공략집으로 이동" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', padding: '4px 8px 4px 2px', border: '2px solid #000', borderRadius: '8px', backgroundColor: '#fff', color: '#000', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}><ChevronLeft size={14} />공략집</a>
        <h1 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>트릭컬 모집 시뮬레이터</h1>
      </header>

      <main style={{ display: scene ? 'none' : 'block', flex: 1, overflowY: 'auto', padding: '16px' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {loadError ? (
            <div style={{ ...PANEL_STYLE, textAlign: 'center', fontWeight: 600 }}>
              <p style={{ margin: '8px 0 12px' }}>사도 목록을 불러오지 못했습니다.</p>
              <button onClick={handleRetry} style={{ ...BUTTON_STYLE, backgroundColor: '#fff' }}>다시 시도</button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              {drawButtons}
              <button onClick={handleSceneToggle} aria-pressed={sceneOn} style={{ ...BUTTON_STYLE, gridColumn: '1 / -1', justifySelf: 'end', padding: '6px 12px', fontSize: '13px', borderWidth: '2px', borderRadius: '8px', backgroundColor: sceneOn ? '#fde047' : '#fff' }}>모집 연출 {sceneOn ? '켜짐' : '꺼짐'}</button>
            </div>
          )}

          {/* 모집 결과 */}
          <section style={{ ...PANEL_STYLE, display: 'grid', alignItems: 'center' }}>
            {/* 결과 수와 관계없이 칸 높이를 카드 2줄로 유지하는 보이지 않는 카드 */}
            <div aria-hidden="true" style={{ ...RESULT_GRID_STYLE, visibility: 'hidden' }}>
              {[0, 1].map(row => <div key={row} style={{ gridColumn: 1 }}><CardFront name="네르" grade="3성" /></div>)}
            </div>
            {results.length === 0 ? (
              <p style={{ gridArea: '1 / 1', margin: 0, textAlign: 'center', color: '#6b7280', fontWeight: 600 }}>모집 버튼을 눌러 주세요.</p>
            ) : (
              <div style={RESULT_GRID_STYLE}>
                {results.map((result, idx) => (
                  <div key={`${drawId}-${idx}`} style={results.length === 1 ? { gridColumn: 3 } : undefined}>
                    <ResultCard result={result} flipDelay={revealed ? null : FLIP_START + idx * FLIP_INTERVAL} onFlipEnd={idx === results.length - 1 ? reveal : undefined} />
                  </div>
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
              <button onClick={handleReset} disabled={revealed && total === 0} style={{ ...BUTTON_STYLE, padding: '6px 12px', fontSize: '13px', borderWidth: '2px', borderRadius: '8px', backgroundColor: '#fff', opacity: total === 0 ? 0.5 : 1 }}>초기화</button>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', fontWeight: 600 }}>
              <tbody>
                {GRADES.map(grade => (
                  <tr key={grade} style={{ borderTop: '1px solid #d1d5db' }}>
                    <th scope="row" style={{ padding: '6px 0', textAlign: 'left' }}><GradeLabel grade={grade} /></th>
                    <td style={{ textAlign: 'right' }}>{shownCounts[grade].toLocaleString()}명</td>
                    <td style={{ textAlign: 'right', width: '35%' }}>{total ? (shownCounts[grade] / total * 100).toFixed(2) : '0.00'}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <button onClick={() => setShowDrawn(true)} disabled={revealed && total === 0} style={{ ...BUTTON_STYLE, backgroundColor: '#fff', opacity: total === 0 ? 0.5 : 1 }}>뽑은 사도</button>
        </div>
      </main>

      {scene && (
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex' }}>
          {scene.step === 'stamp' ? (
            <>
              <StampScene results={scene.results} onDone={handleStampDone} />
              <button onClick={handleSkip} style={{ position: 'absolute', top: '12px', right: '12px', padding: '7px 16px', border: 0, borderRadius: '999px', backgroundColor: 'rgba(0, 0, 0, 0.5)', color: '#fff', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}>건너뛰기</button>
            </>
          ) : (
            <ResultScene results={scene.results} renderCard={result => <CardFront {...result} />} drawButtons={drawButtons} onClose={() => setScene(null)} />
          )}
        </div>
      )}
      {sceneFlash && <div className="scene-flash" onAnimationEnd={() => setSceneFlash(false)} />}

      <footer style={{ position: 'relative', zIndex: 1, padding: '6px 12px', borderTop: '2px solid #000', backgroundColor: '#f3f4f6', color: '#6b7280', fontSize: '11px', textAlign: 'center', wordBreak: 'keep-all', flexShrink: 0 }}>
        본 사이트는 수익이 없는 팬 메이드 2차 창작 사이트로, <span style={{ whiteSpace: 'nowrap' }}>(주)에피드게임즈</span>와 관련이 없습니다.<br />
        사용된 모든 데이터의 저작권은 <span style={{ whiteSpace: 'nowrap' }}>(주)에피드게임즈</span>에 있습니다.
      </footer>

      {showDrawn && <DrawnDialog apostles={drawnApostles} onClose={() => setShowDrawn(false)} />}
    </div>
  );
}

export default GachaApp;
