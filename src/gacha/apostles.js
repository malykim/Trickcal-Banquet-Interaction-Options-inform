import Papa from 'papaparse';
import { GRADE_RATES } from './gacha.js';

// 구글 시트 "사도 목록" 탭
const APOSTLE_SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQw9qbxyj6z7z88VGTMXOtXMFU09MuE3U7ekxOToeA9axoovVZLHrJMEIQcz30rWHqLUVlToyOYvQBl/pub?gid=803783095&single=true&output=csv';

// 탭 형식: A 이름 | B 성급 | C 성격 (헤더 없음, 성급·성격은 바뀌는 행에만 기입)
// 반환: { 등급: [{ name, type }, ...] }. type은 성격. 확률이 틀어지지 않도록 잘못된 데이터는 에러 처리
export const parseApostles = (rows) => {
  const pool = Object.fromEntries(Object.keys(GRADE_RATES).map(grade => [grade, []]));
  let grade = '';
  let type = '';
  for (const row of rows) {
    const name = row[0]?.trim();
    grade = row[1]?.trim() || grade;
    type = row[2]?.trim() || type;
    if (!name) continue;
    if (!Object.hasOwn(pool, grade)) throw new Error(`성급 값 확인 필요: ${name}(${grade || '-'})`);
    pool[grade].push({ name, type });
  }
  const emptyGrade = Object.keys(pool).find(g => pool[g].length === 0);
  if (emptyGrade) throw new Error(`사도 없는 성급: ${emptyGrade}`);
  return pool;
};

export const fetchApostles = () => new Promise((resolve, reject) => {
  Papa.parse(`${APOSTLE_SHEET_URL}&t=${Date.now()}`, {
    download: true, header: false, skipEmptyLines: 'greedy',
    error: reject,
    complete: (results) => {
      try {
        resolve(parseApostles(results.data));
      } catch (err) {
        reject(err);
      }
    }
  });
});
