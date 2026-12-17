import React, { useState, useEffect, useCallback } from 'react';
import Papa from 'papaparse';
import { User, RefreshCcw, ChevronLeft, Type } from 'lucide-react';

const QUESTION_SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQw9qbxyj6z7z88VGTMXOtXMFU09MuE3U7ekxOToeA9axoovVZLHrJMEIQcz30rWHqLUVlToyOYvQBl/pub?gid=60685188&single=true&output=csv';

const FALLBACK_IMG = '/daesin.webp'; // 사도 이미지 없을 때 대체 이미지

// 이미지 로드 실패 시 대체 이미지로 1회만 교체 (대체 이미지도 실패하면 반복하지 않음)
const handleImgError = (e) => {
  if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG;
};

const CHOSUNG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// 한글 자음/모음 분해 함수
const decomposeHangul = (str) => {
  if (!str) return "";
  const JUNGSUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
  const JONGSUNG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  let result = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i) - 44032;
    if (code > -1 && code < 11172) {
      const cho = Math.floor(code / 588);
      const jung = Math.floor((code % 588) / 28);
      const jong = code % 28;
      result += CHOSUNG[cho] + JUNGSUNG[jung] + (JONGSUNG[jong] || "");
    } else {
      result += str[i];
    }
  }
  return result;
};

// 초성만 추출하는 함수 (띄어쓰기 유지)
const getChosung = (str) => {
  if (!str) return "";
  let result = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i) - 44032;
    if (code >= 0 && code <= 11171) {
      result += CHOSUNG[Math.floor(code / 588)];
    } else {
      result += str[i];
    }
  }
  return result;
};

// 사이드바 성격 그룹 표시 순서 (목록에 없는 성격은 맨 뒤)
const TYPE_ORDER = ['공명', '순수', '냉정', '광기', '활발', '우울'];
const typeRank = (t) => (TYPE_ORDER.includes(t) ? TYPE_ORDER.indexOf(t) : TYPE_ORDER.length);

const TYPE_COLORS = {
  '냉정': '#2563eb', '광기': '#dc2626', '활발': '#eab308', '우울': '#9333ea', '순수': '#16a34a', '기타': '#78716c',
  '공명': 'linear-gradient(90deg, #ffadad, #ffd6a5, #fdffb6, #caffbf, #9bf6ff, #a0c4ff, #bdb2ff, #ffc6ff)'
};

function App() {
  const [data, setData] = useState([]);
  const [charGroups, setCharGroups] = useState({});
  const [selectedChar, setSelectedChar] = useState(null);
  const [highlightedQuestion, setHighlightedQuestion] = useState(null); // 하이라이트 상태 추가
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMode, setSearchMode] = useState('char');
  const [loading, setLoading] = useState(true); // 첫 로드
  const [refreshing, setRefreshing] = useState(false); // 새로고침 (기존 화면 유지)
  const [loadError, setLoadError] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  
  const [isHungeul, setIsHungeul] = useState(() => {
    try {
      const saved = localStorage.getItem('font-setting');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  // 🔄 브라우저 뒤로가기(History API) 제어
  useEffect(() => {
    const handlePopState = (e) => {
      if (e.state && e.state.page === 'detail') {
        setSelectedChar(e.state.char);
      } else {
        setSelectedChar(null);
        setHighlightedQuestion(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // 사도 선택 (뒤로가기 기록 남기기 포함)
  const handleCharSelect = (name, question = null) => {
    if (selectedChar !== name) {
      window.history.pushState({ page: 'detail', char: name }, '', '');
    }
    setSelectedChar(name);
    setHighlightedQuestion(question);
  };

  useEffect(() => {
    localStorage.setItem('font-setting', JSON.stringify(isHungeul));
  }, [isHungeul]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ✨ 자동 스크롤 기능
  useEffect(() => {
    if (!highlightedQuestion) return;
    const timer = setTimeout(() => {
      const el = document.getElementById('highlighted-row');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
    return () => clearTimeout(timer);
  }, [highlightedQuestion, selectedChar]);

  const getFontStyle = (isTitle = false) => ({
    fontFamily: isHungeul ? 'Hungeul, sans-serif' : 'sans-serif',
    fontWeight: isHungeul ? 'normal' : (isTitle ? '900' : 'bold'),
  });

  // 상태 변경은 모두 비동기 콜백 안에서만 (effect 안 동기 setState 방지)
  const fetchData = useCallback(() => {
    const t = new Date().getTime();
    Papa.parse(`${QUESTION_SHEET_URL}&t=${t}`, {
      download: true, header: false, skipEmptyLines: 'greedy',
      error: (err) => {
        console.error(err);
        setLoadError(true);
        setLoading(false);
        setRefreshing(false);
      },
      complete: (results) => {
        const rows = results.data;
        // 정리본 형식: A 사도명 | B 성격 | C 질문 | D 3점 답 (사도명·성격은 사도 첫 행에만 기입)
        let currentName = ""; let currentType = "기타";
        const refined = []; const groups = {};
        
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length < 2) continue;
          if (row[0]?.trim()) {
            currentName = row[0].trim();
            currentType = row[1]?.trim() || "기타";
          }
          const question = row[2]?.trim();
          const answer = row[3]?.trim();
          
          if (currentName) {
            if (!groups[currentType]) groups[currentType] = new Set();
            groups[currentType].add(currentName);
          }
          if (currentName && question && answer) {
            // 🚀 속도 최적화: 데이터를 불러올 때 미리 자모 분해 & 초성을 계산해 둠!
            refined.push({ 
              charName: currentName, 
              question, 
              answer, 
              type: currentType,
              decomposedQ: decomposeHangul(question.toLowerCase()),
              chosungQ: getChosung(question.toLowerCase())
            });
          }
        }
        const finalGroups = {};
        Object.keys(groups).sort((a, b) => typeRank(a) - typeRank(b) || a.localeCompare(b)).forEach(t => finalGroups[t] = Array.from(groups[t]).sort());
        setCharGroups(finalGroups);
        setData(refined);
        setLoadError(false);
        setLoading(false);
        setRefreshing(false);
      }
    });
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const filteredLines = data.filter(item => item.charName === selectedChar);
  // 성격은 사도 목록 그룹에서 찾음 (대사 없는 사도도 색 표시)
  const selectedType = Object.keys(charGroups).find(t => charGroups[t].includes(selectedChar));
  const headerBg = TYPE_COLORS[selectedType] || '#000';
  const firstHighlightIdx = filteredLines.findIndex(line => line.question === highlightedQuestion);

  const getCharImgPath = (name) => {
    const now = new Date();
    const isAprilFool = now.getMonth() === 3 && now.getDate() === 1;
    const folder = isAprilFool ? 'images_BV' : 'images';
    return `/${folder}/${name}.webp`;
  };

  // 🚀 검색어 미리 계산 (렌더링 속도 최적화)
  const lowerSearch = searchTerm.toLowerCase();
  const decomposedSearch = decomposeHangul(lowerSearch);
  const isChosungSearch = /^([ㄱ-ㅎ\s]+)$/.test(lowerSearch);
  // '이리' 처럼 단어의 첫 초성이 맞는지 검사하는 정규식 (^ 또는 띄어쓰기 뒤에 초성이 오는지)
  const chosungRegex = isChosungSearch ? new RegExp(`(^|\\s)${lowerSearch.trim()}`) : null;

  // 💬 대사 검색 필터링 로직 (최적화 완료)
  const filteredDialogues = searchMode === 'dialogue' && searchTerm
    ? data.filter(item => {
        if (isChosungSearch) return chosungRegex.test(item.chosungQ);
        return item.decomposedQ.includes(decomposedSearch);
      })
    : [];

  if (loading) return <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>데이터 동기화 중...</div>;
  if (loadError && data.length === 0) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: '100vh', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
      데이터를 불러오지 못했습니다.
      <button onClick={handleRefresh} disabled={refreshing} style={{ padding: '8px 16px', border: '2px solid #000', borderRadius: '8px', background: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>{refreshing ? '불러오는 중...' : '다시 시도'}</button>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', height: '100vh', backgroundColor: '#e5e7eb', fontFamily: 'sans-serif', overflow: 'hidden' }}>
      
      {/* ✨ 형광펜 하이라이트 애니메이션 스타일 */}
      <style>
        {`
          @keyframes highlightFlash {
            0% { background-color: #fef08a; }
            50% { background-color: #a3e635; }
            100% { background-color: #fef08a; }
          }
          .highlighted-td {
            animation: highlightFlash 1.5s infinite alternate !important;
            color: #000 !important;
          }
        `}
      </style>

      {(!isMobile || (isMobile && !selectedChar)) && (
        <aside style={{ width: isMobile ? '100%' : '320px', height: '100%', backgroundColor: '#fff', borderRight: isMobile ? 'none' : '4px solid #000', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <div style={{ padding: '20px', backgroundColor: '#f59e0b', borderBottom: '4px solid #000', color: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h1 style={{ ...getFontStyle(true), fontSize: '18px', margin: 0 }}>트릭컬 연회장 공략집</h1>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => setIsHungeul(!isHungeul)} title="폰트 변경" style={{ background: '#fff', border: '2px solid #000', color: '#000', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Type size={18} /></button>
                <button onClick={handleRefresh} disabled={refreshing} title={loadError ? '새로고침 (마지막 시도 실패)' : '새로고침'} style={{ background: 'none', border: 'none', color: loadError ? '#7f1d1d' : '#fff', cursor: refreshing ? 'wait' : 'pointer', opacity: refreshing ? 0.5 : 1 }}><RefreshCcw size={20} /></button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <button onClick={() => { setSearchMode('char'); setSearchTerm(''); }} style={{ ...getFontStyle(), flex: 1, padding: '8px', background: searchMode === 'char' ? '#fff' : 'transparent', color: searchMode === 'char' ? '#f59e0b' : '#fff', border: searchMode === 'char' ? '2px solid #000' : '2px solid #fff', borderRadius: '8px', fontSize: '14px', cursor: 'pointer' }}>👤 사도 검색</button>
              <button onClick={() => { setSearchMode('dialogue'); setSearchTerm(''); }} style={{ ...getFontStyle(), flex: 1, padding: '8px', background: searchMode === 'dialogue' ? '#fff' : 'transparent', color: searchMode === 'dialogue' ? '#f59e0b' : '#fff', border: searchMode === 'dialogue' ? '2px solid #000' : '2px solid #fff', borderRadius: '8px', fontSize: '14px', cursor: 'pointer' }}>💬 대사 검색</button>
            </div>

            <input type="text" placeholder={searchMode === 'char' ? "사도 이름 검색..." : "대사 내용 검색..."} value={searchTerm} style={{ ...getFontStyle(), width: '100%', padding: '10px', borderRadius: '4px', border: '2px solid #000', outline: 'none', color: '#000', boxSizing: 'border-box' }} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '16px', backgroundColor: searchMode === 'dialogue' ? '#f3f4f6' : '#fff' }}>
            
            {/* 👤 사도 검색 화면 */}
            {searchMode === 'char' && Object.keys(charGroups).map(type => {
              const chars = charGroups[type].filter(name => {
                if (!searchTerm) return true;
                const lowerName = name.toLowerCase();
                if (isChosungSearch) return getChosung(lowerName).includes(lowerSearch);
                return decomposeHangul(lowerName).includes(decomposedSearch);
              });
              
              if (chars.length === 0) return null;

              return (
                <div key={type} style={{ border: '3px solid #000', borderRadius: '12px', marginBottom: '20px', overflow: 'hidden', backgroundColor: '#fff', boxShadow: '4px 4px 0px 0px #000' }}>
                  <div style={{ ...getFontStyle(true), padding: '6px', fontSize: '15px', color: type === '공명' ? '#333' : '#fff', background: type === '공명' ? TYPE_COLORS['공명'] : (TYPE_COLORS[type] || '#78716c'), textAlign: 'center', borderBottom: '3px solid #000' }}>{type}</div>
                  <div style={{ padding: '8px', display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)', gap: '8px' }}>
                    {chars.map(name => (
                      <button key={name} onClick={() => handleCharSelect(name)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px', border: '2px solid #000', borderRadius: '8px', backgroundColor: selectedChar === name ? '#fef3c7' : '#fff', cursor: 'pointer' }}>
                        <div style={{ width: '45px', height: '45px', borderRadius: '50%', marginBottom: '6px', border: '2px solid #000', overflow: 'hidden', backgroundColor: '#eee' }}>
                          <img src={getCharImgPath(name)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={handleImgError} />
                        </div>
                        <span style={{ ...getFontStyle(), fontSize: '14px' }}>{name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* 💬 대사 검색 화면 */}
            {searchMode === 'dialogue' && (
              <>
                {!searchTerm ? (
                  <div style={{ ...getFontStyle(), textAlign: 'center', color: '#6b7280', marginTop: '40px' }}>검색할 대사를 입력해 주세요.</div>
                ) : filteredDialogues.length === 0 ? (
                  <div style={{ ...getFontStyle(), textAlign: 'center', color: '#6b7280', marginTop: '40px' }}>일치하는 대사가 없습니다.</div>
                ) : (
                  filteredDialogues.map((item, idx) => (
                    <div 
                      key={idx} 
                      onClick={() => handleCharSelect(item.charName, item.question)} 
                      style={{ border: '3px solid #000', borderRadius: '8px', marginBottom: '12px', backgroundColor: '#fff', padding: '12px', cursor: 'pointer', boxShadow: '3px 3px 0px 0px #000', transition: 'transform 0.1s' }}
                      onMouseDown={(e) => e.currentTarget.style.transform = 'translate(2px, 2px)'}
                      onMouseUp={(e) => e.currentTarget.style.transform = 'none'}
                      onMouseLeave={(e) => e.currentTarget.style.transform = 'none'}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', borderBottom: '2px dashed #e5e7eb', paddingBottom: '8px' }}>
                        <img src={getCharImgPath(item.charName)} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', border: '2px solid #000', backgroundColor: '#eee' }} onError={handleImgError} />
                        <span style={{ ...getFontStyle(), fontWeight: 'bold', fontSize: '15px' }}>{item.charName}</span>
                      </div>
                      <div style={{ ...getFontStyle(), fontSize: '14px', fontWeight: 'bold', color: '#b91c1c', wordBreak: 'keep-all', lineHeight: '1.4' }}>
                        <span style={{ color: '#000', marginRight: '4px' }}>Q.</span>{item.question}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </aside>
      )}
      
      {(!isMobile || (isMobile && selectedChar)) && (
        <main style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '15px' : '40px', scrollBehavior: 'smooth' }}>
          {selectedChar ? (
            <div style={{ maxWidth: '900px', margin: '0 auto' }}>
              <div style={{ backgroundColor: '#fff', border: '5px solid #000', boxShadow: isMobile ? '8px 8px 0px 0px #000' : '15px 15px 0px 0px #000', marginBottom: '20px' }}>
                {isMobile && (
                  <button onClick={() => window.history.back()} style={{ ...getFontStyle(), display: 'flex', alignItems: 'center', gap: '5px', padding: '12px', background: '#000', color: '#fff', border: 'none', width: '100%', cursor: 'pointer', fontWeight: 'bold' }}><ChevronLeft size={20} /> 목록으로 돌아가기</button>
                )}
                <div style={{ padding: '25px', color: selectedType === '공명' ? '#333' : '#fff', borderBottom: '5px solid #000', background: headerBg, display: 'flex', alignItems: 'center', gap: '20px' }}>
                  <div style={{ width: isMobile ? '60px' : '80px', height: isMobile ? '60px' : '80px', border: '4px solid #fff', borderRadius: '12px', overflow: 'hidden', backgroundColor: '#fff' }}>
                    <img src={getCharImgPath(selectedChar)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={handleImgError} />
                  </div>
                  <h2 style={{ ...getFontStyle(true), fontSize: isMobile ? '32px' : '48px', margin: 0 }}>{selectedChar}</h2>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#000', color: '#fff' }}>
                      <th style={{ padding: '15px', borderRight: '3px solid #000', width: '55%' }}>사도의 질문</th>
                      <th style={{ padding: '15px', width: '45%' }}>교주의 답변</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLines.length === 0 && (
                      <tr>
                        <td colSpan={2} style={{ ...getFontStyle(), padding: '25px', textAlign: 'center', color: '#6b7280', backgroundColor: '#fff' }}>등록된 대사가 없습니다.</td>
                      </tr>
                    )}
                    {filteredLines.map((line, idx) => {
                      const isHighlighted = line.question === highlightedQuestion;
                      return (
                        <tr 
                          key={idx} 
                          id={idx === firstHighlightIdx ? 'highlighted-row' : `row-${idx}`}
                          style={{ borderBottom: isHighlighted ? '5px solid #16a34a' : '3px solid #000' }}
                        >
                          <td className={isHighlighted ? 'highlighted-td' : ''} style={{ ...getFontStyle(), padding: isMobile ? '15px' : '25px', fontSize: isMobile ? '14px' : '17px', fontWeight: 'bold', borderRight: '3px solid #000', backgroundColor: isHighlighted ? '#a3e635' : '#fffde6', wordBreak: 'keep-all' }}>{line.question}</td>
                          <td className={isHighlighted ? 'highlighted-td' : ''} style={{ ...getFontStyle(), padding: isMobile ? '15px' : '25px', fontSize: isMobile ? '15px' : '18px', fontWeight: '900', backgroundColor: isHighlighted ? '#86efac' : '#f0fff4', textAlign: 'center', color: '#14532d', wordBreak: 'keep-all' }}>{line.answer}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: 0.1 }}>
              <User size={150} /><p style={{ fontSize: '32px', fontWeight: '900' }}>사도를 선택해 주세요</p>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

export default App;
