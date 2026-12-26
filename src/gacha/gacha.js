// 상시 모집 등급별 확률 합계(%). 같은 등급 사도끼리 균등하게 나눠 가짐
export const GRADE_RATES = { '엘다인': 0.32, '3성': 2.68, '2성': 21, '1성': 76 };

// 10회 모집의 마지막 칸(2성 이상 확정): 1성 확률을 2성에 합침
export const GUARANTEED_RATES = { '엘다인': 0.32, '3성': 2.68, '2성': 97 };

const pickGrade = (rates, random) => {
  const entries = Object.entries(rates);
  let roll = random() * entries.reduce((sum, [, rate]) => sum + rate, 0);
  for (const [grade, rate] of entries) {
    if (roll < rate) return grade;
    roll -= rate;
  }
  return entries[entries.length - 1][0]; // 부동소수점 오차 대비
};

// pool: { 등급: [{ name, type }, ...] }
const draw = (pool, rates, random) => {
  const grade = pickGrade(rates, random);
  const apostles = pool[grade];
  return { ...apostles[Math.floor(random() * apostles.length)], grade };
};

export const drawOnce = (pool, random = Math.random) => draw(pool, GRADE_RATES, random);

export const drawTen = (pool, random = Math.random) =>
  Array.from({ length: 10 }, (_, i) => draw(pool, i === 9 ? GUARANTEED_RATES : GRADE_RATES, random));
