// 뽑은 사도 기록을 브라우저(localStorage)에 보관
// 기록 형태: { 사도명: { type, grade, count } }
const STORAGE_KEY = 'gacha-record';

// 저장이 막혔거나 내용이 깨졌으면 빈 기록으로 시작
export const loadRecord = (grades) => {
  try {
    const saved = Object.entries(JSON.parse(localStorage.getItem(STORAGE_KEY)) || {});
    return Object.fromEntries(saved.filter(([, item]) => grades.includes(item?.grade) && Number.isInteger(item.count) && item.count > 0));
  } catch {
    return {};
  }
};

export const saveRecord = (record) => {
  try {
    if (Object.keys(record).length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch (err) {
    console.warn('모집 기록 저장 실패', err);
  }
};

// 모집 결과를 기록에 더함 (amount가 -1이면 뺌). 0회가 된 사도는 지움
export const addToRecord = (record, results, amount = 1) => {
  const next = { ...record };
  results.forEach(({ name, type, grade }) => {
    const count = (next[name]?.count || 0) + amount;
    if (count > 0) next[name] = { type, grade, count };
    else delete next[name];
  });
  return next;
};
