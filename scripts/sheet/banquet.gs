/**
 * 트릭컬 연회장 공략집 - 구글 시트용 Apps Script
 *
 * 설치: 시트 메뉴 [확장 프로그램] > [Apps Script] 에 이 파일 내용 붙여넣고 저장.
 * 시트를 새로고침하면 상단 메뉴에 "연회 도구"가 생김.
 *
 * 기능
 *  - 사도 추가: 이름·성격·성급 입력 → 목록 탭 재정렬 + 대사 탭 정렬 위치에 삽입 (잡지식 시트에서 3점 답 채움)
 *  - 대사 재확인: 대사 탭의 빈칸을 잡지식 시트에서 다시 찾아 채움 (이미 채워진 칸은 유지)
 */

const CONFIG = {
  LIST_SHEET: '사도 목록',            // 사도 목록 탭 (A 이름 | B 성급 | C 성격, 헤더 없음)
  DIALOGUE_SHEET: '연회장 대사 정리본', // 간소화 대사 탭 (A 사도명 | B 성격 | C 질문 | D 3점 답)
  COMMUNITY_SPREADSHEET_ID: '1VZ9t_ModMFTI4J9jwyXARLqi5PUUmJEbdPOtRR0jhWw', // 잡지식 시트
  COMMUNITY_TAB: (type) => `연회장 대사 및 호감도 (${type})`,            // 잡지식 성격별 탭 이름
  COMMUNITY_TYPE_MAP: { '공명': '순수' }, // 잡지식에 탭이 없는 성격 → 대신 찾을 탭
  ROWS_PER_APOSTLE: 20,               // 사도당 최소 행 수 (빈 입력칸 포함)
};

const TYPE_ORDER = ['공명', '순수', '냉정', '광기', '활발', '우울'];
const GRADE_ORDER = ['엘다인', '3성', '2성', '1성'];
const WARN_COLOR = '#e0e0e0';     // 3점 답 2개 이상 (C:D열)
const COMPLETE_COLOR = '#ffb74d'; // 질문·3점 답 모두 채워진 사도 (A열)
const TYPE_COLORS = {             // 성격 색 (B열)
  '광기': '#f8b4b4',
  '활발': '#fde68a',
  '냉정': '#bfdbfe',
  '우울': '#ddd6fe',
  '순수': '#bbf7d0',
  '공명': '#ffffff',
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('연회 도구')
    .addItem('사도 추가', 'showAddApostleDialog')
    .addItem('대사 재확인', 'refillDialogues')
    .addToUi();
}

// ---------- 공통 ----------

function getSheetOrThrow_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error(`탭 "${name}" 없음. CONFIG 확인 필요.`);
  return sheet;
}

const cellText_ = (v) => String(v ?? '').trim();

// 전각 숫자(０-９)를 반각으로 변환
const normalizeDigits_ = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

// 질문 비교용: 공백 차이 무시
const questionKey_ = (s) => s.replace(/\s+/g, ' ').trim();

/** 목록 탭 읽기. 성급·성격 빈칸은 윗 행 값 이어받음. */
function readApostleList_() {
  const values = getSheetOrThrow_(CONFIG.LIST_SHEET).getDataRange().getValues();
  const list = [];
  let grade = '';
  let type = '';
  for (const row of values) {
    const name = cellText_(row[0]);
    if (cellText_(row[1])) grade = cellText_(row[1]);
    if (cellText_(row[2])) type = cellText_(row[2]);
    if (name) list.push({ name, grade, type });
  }
  return list;
}

/** 성격 → 성급 → 가나다(유니코드) 순 정렬. 규칙 밖 값 있으면 에러. */
function sortApostles_(list) {
  const invalid = list.filter((a) => !TYPE_ORDER.includes(a.type) || !GRADE_ORDER.includes(a.grade));
  if (invalid.length) {
    throw new Error('성격/성급 값 확인 필요: ' + invalid.map((a) => `${a.name}(${a.grade || '-'}/${a.type || '-'})`).join(', '));
  }
  const names = new Set();
  const dup = list.filter((a) => names.has(a.name) || !names.add(a.name));
  if (dup.length) throw new Error('중복 이름: ' + dup.map((a) => a.name).join(', '));

  return [...list].sort((a, b) =>
    TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
    GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade) ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  );
}

/**
 * 목록 탭에 쓰기. 성급·성격은 바로 윗 행과 다를 때만 기입하고 같은 값끼리 세로 병합 (기존 형식 유지).
 * 병합된 칸의 중간에 쓴 값은 사라지므로, 쓰기 전에 병합을 먼저 풀어야 함.
 */
function writeApostleList_(sorted) {
  let prevGrade = '';
  let prevType = '';
  const rows = sorted.map((a) => {
    const row = [a.name, a.grade !== prevGrade ? a.grade : '', a.type !== prevType ? a.type : ''];
    prevGrade = a.grade;
    prevType = a.type;
    return row;
  });
  const sheet = getSheetOrThrow_(CONFIG.LIST_SHEET);
  sheet.getRange(1, 2, sheet.getMaxRows(), 2).breakApart();
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 3).clearContent();
  sheet.getRange(1, 1, rows.length, 3).setValues(rows);
  mergeLabelCells_(sheet, rows, 2);
  mergeLabelCells_(sheet, rows, 3);
}

/** 값이 있는 행부터 다음 값이 나오기 전 행까지 세로 병합. column은 1부터 시작. */
function mergeLabelCells_(sheet, rows, column) {
  let start = 0;
  for (let i = 1; i <= rows.length; i++) {
    if (i < rows.length && !rows[i][column - 1]) continue;
    if (i - start > 1) sheet.getRange(start + 1, column, i - start, 1).merge();
    start = i;
  }
}

/**
 * 잡지식 형식 (A 사도명 | B 대사 | C 선택지 | D 호감도, 1행 헤더) 파싱.
 * 반환: Map<사도명, Array<{ question, answers: string[] }>> (질문 순서 유지)
 */
function parseDialogues_(values) {
  const byName = new Map();
  let name = '';
  let current = null;
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (cellText_(row[0])) {
      name = cellText_(row[0]);
      current = null;
    }
    if (!name) continue;
    if (!byName.has(name)) byName.set(name, []);
    const question = cellText_(row[1]);
    if (question) {
      current = { question, answers: [] };
      byName.get(name).push(current);
    }
    const answer = cellText_(row[2]);
    if (current && answer && normalizeDigits_(cellText_(row[3])) === '3') {
      current.answers.push(answer);
    }
  }
  return byName;
}

/** 잡지식 시트에서 성격 탭 읽기. 같은 실행 안에서는 탭별로 한 번만 읽음. */
function createCommunityReader_() {
  let spreadsheet = null;
  const cache = new Map();
  return (type) => {
    const tabName = CONFIG.COMMUNITY_TAB(CONFIG.COMMUNITY_TYPE_MAP[type] || type);
    if (!cache.has(tabName)) {
      spreadsheet = spreadsheet || SpreadsheetApp.openById(CONFIG.COMMUNITY_SPREADSHEET_ID);
      const sheet = spreadsheet.getSheetByName(tabName);
      if (!sheet) throw new Error(`잡지식 시트에 탭 "${tabName}" 없음. CONFIG 확인 필요.`);
      cache.set(tabName, parseDialogues_(sheet.getDataRange().getValues()));
    }
    return cache.get(tabName);
  };
}

// ---------- 사도 추가 ----------

function showAddApostleDialog() {
  const options = (list) => list.map((v) => `<option value="${v}">${v}</option>`).join('');
  const html = `
<style>
  body { font-family: sans-serif; font-size: 14px; }
  label { display: block; margin-top: 10px; }
  input, select { width: 100%; padding: 6px; box-sizing: border-box; margin-top: 4px; }
  button { margin-top: 16px; padding: 8px 16px; }
  #result { margin-top: 12px; white-space: pre-wrap; }
</style>
<label>사도명<input id="name" autofocus></label>
<label>성격<select id="type">${options(TYPE_ORDER)}</select></label>
<label>성급<select id="grade">${options(GRADE_ORDER)}</select></label>
<button id="submit" onclick="submitForm()">추가</button>
<button onclick="google.script.host.close()">닫기</button>
<div id="result"></div>
<script>
  function submitForm() {
    const btn = document.getElementById('submit');
    const result = document.getElementById('result');
    btn.disabled = true;
    result.textContent = '처리 중...';
    google.script.run
      .withSuccessHandler((msg) => { result.textContent = msg; btn.disabled = false; })
      .withFailureHandler((err) => { result.textContent = '오류: ' + err.message; btn.disabled = false; })
      .addApostle(
        document.getElementById('name').value,
        document.getElementById('type').value,
        document.getElementById('grade').value
      );
  }
</script>`;
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput(html).setWidth(320).setHeight(360),
    '사도 추가'
  );
}

/** 사도 블록 행 생성. 첫 행에만 사도명·성격, 최소 행 수까지 빈칸 보충. */
function buildApostleBlock_(apostle, questions) {
  const rows = [];
  const colors = [];
  for (const q of questions) {
    const answers = q.answers.length ? q.answers : [''];
    const color = answers.length > 1 ? WARN_COLOR : null;
    for (const ans of answers) {
      rows.push(['', '', q.question, ans]);
      colors.push([null, null, color, color]);
    }
  }
  while (rows.length < CONFIG.ROWS_PER_APOSTLE) {
    rows.push(['', '', '', '']);
    colors.push([null, null, null, null]);
  }
  rows[0][0] = apostle.name;
  rows[0][1] = apostle.type;
  return { rows, colors };
}

function addApostle(rawName, rawType, rawGrade) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);
  try {
    const apostle = { name: cellText_(rawName), type: cellText_(rawType), grade: cellText_(rawGrade) };
    if (!apostle.name) return '사도명을 입력하세요.';
    if (!TYPE_ORDER.includes(apostle.type)) return `성격 값 오류: ${apostle.type}`;
    if (!GRADE_ORDER.includes(apostle.grade)) return `성급 값 오류: ${apostle.grade}`;

    const list = readApostleList_();
    if (list.some((a) => a.name === apostle.name)) return `이미 있음: ${apostle.name}`;

    // 1. 목록 탭 추가 + 재정렬
    const sorted = sortApostles_([...list, apostle]);
    writeApostleList_(sorted);

    // 2. 잡지식에서 대사 찾기
    const questions = createCommunityReader_()(apostle.type).get(apostle.name) || [];
    const { rows, colors } = buildApostleBlock_(apostle, questions);

    // 3. 대사 탭 삽입 위치: 정렬상 뒤에 오는 사도 중 대사 탭에 있는 첫 사도의 첫 행 앞
    const sheet = getSheetOrThrow_(CONFIG.DIALOGUE_SHEET);
    const lastRow = sheet.getLastRow();
    const firstRowByName = new Map();
    if (lastRow >= 2) {
      sheet.getRange(2, 1, lastRow - 1, 1).getValues().forEach((r, i) => {
        const n = cellText_(r[0]);
        if (n && !firstRowByName.has(n)) firstRowByName.set(n, i + 2);
      });
    }
    const next = sorted.slice(sorted.findIndex((a) => a.name === apostle.name) + 1)
      .find((a) => firstRowByName.has(a.name));
    let insertAt;
    if (next) {
      insertAt = firstRowByName.get(next.name);
      sheet.insertRowsBefore(insertAt, rows.length);
    } else {
      insertAt = Math.max(lastRow, 1) + 1;
      sheet.insertRowsAfter(Math.max(lastRow, 1), rows.length);
    }

    const block = sheet.getRange(insertAt, 1, rows.length, 4);
    block.setValues(rows);
    block.setBackgrounds(colors);
    block.setFontWeight('normal');
    block.setBorder(false, false, false, false, false, false);
    sheet.getRange(insertAt + rows.length - 1, 1, 1, 4)
      .setBorder(null, null, true, null, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID_THICK);
    applyColors_(sheet);

    const filled = rows.filter((r) => r[3]).length;
    const report = [`추가 완료: ${apostle.name} (${apostle.type} / ${apostle.grade})`, `대사 탭 ${insertAt}행부터 ${rows.length}행`];
    report.push(questions.length
      ? `잡지식에서 질문 ${questions.length}개, 3점 답 ${filled}개 채움`
      : '잡지식 시트에서 못 찾음 → 빈칸 생성. 나중에 "대사 재확인"으로 채우기 가능');
    return report.join('\n');
  } finally {
    lock.releaseLock();
  }
}

// ---------- 색 표시 ----------

/** A열: 완성 사도 강조, B열: 성격 색. 사도 블록 전체 행에 칠함. C:D열 색은 건드리지 않음. */
function applyColors_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return;
  const colors = values.slice(1).map(() => [null, null]);
  for (const block of readDialogueBlocks_(values)) {
    const complete = block.rows.every((r) => r.question && r.answer);
    const typeColor = TYPE_COLORS[block.type] || null;
    for (const r of block.rows) colors[r.index - 1] = [complete ? COMPLETE_COLOR : null, typeColor];
  }
  sheet.getRange(2, 1, colors.length, 2).setBackgrounds(colors);
}

// ---------- 대사 재확인 ----------

/** 대사 탭을 사도 블록 단위로 읽기. 첫 행(A 사도명 있는 행)부터 다음 사도 전까지가 한 블록. */
function readDialogueBlocks_(values) {
  const blocks = [];
  for (let i = 1; i < values.length; i++) {
    const name = cellText_(values[i][0]);
    if (name) blocks.push({ name, type: cellText_(values[i][1]), rows: [] });
    if (!blocks.length) continue;
    blocks[blocks.length - 1].rows.push({ index: i, question: cellText_(values[i][2]), answer: cellText_(values[i][3]) });
  }
  return blocks;
}

function refillDialogues() {
  const ui = SpreadsheetApp.getUi();
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);
  try {
    const sheet = getSheetOrThrow_(CONFIG.DIALOGUE_SHEET);
    const values = sheet.getDataRange().getValues();
    const blocks = readDialogueBlocks_(values);
    const readCommunity = createCommunityReader_();

    const qa = values.map((r) => [r[2], r[3]]); // C, D 열 (0행 = 헤더)
    const warnCells = [];
    const notFound = [];
    const stillBlank = [];
    const overflow = [];
    let filledQuestions = 0;
    let filledAnswers = 0;

    for (const block of blocks) {
      if (!block.rows.some((r) => !r.question || !r.answer)) continue;

      const source = readCommunity(block.type).get(block.name);
      if (!source) {
        notFound.push(block.name);
        continue;
      }
      const sourceByKey = new Map(source.map((q) => [questionKey_(q.question), q]));
      const used = new Set(block.rows.filter((r) => r.question).map((r) => questionKey_(r.question)));
      const unused = source.filter((q) => !used.has(questionKey_(q.question)));

      const fill = (row, q) => {
        if (!row.answer && q.answers.length) {
          row.answer = q.answers[0];
          qa[row.index][1] = row.answer;
          filledAnswers++;
          if (q.answers.length > 1) warnCells.push(`C${row.index + 1}:D${row.index + 1}`);
        }
      };

      for (const row of block.rows) {
        if (row.question && !row.answer) {
          const q = sourceByKey.get(questionKey_(row.question));
          if (q) fill(row, q);
        } else if (!row.question && unused.length) {
          const q = unused.shift();
          row.question = q.question;
          qa[row.index][0] = q.question;
          filledQuestions++;
          fill(row, q);
        }
      }
      if (unused.length) overflow.push(`${block.name}(${unused.length})`);
      if (block.rows.some((r) => !r.question || !r.answer)) stillBlank.push(block.name);
    }

    if (values.length > 1) sheet.getRange(2, 3, values.length - 1, 2).setValues(qa.slice(1));
    if (warnCells.length) sheet.getRangeList(warnCells).setBackground(WARN_COLOR);
    applyColors_(sheet);

    const report = [`질문 ${filledQuestions}개, 3점 답 ${filledAnswers}개 채움`];
    if (stillBlank.length) report.push(`아직 빈칸 있는 사도: ${stillBlank.join(', ')}`);
    if (notFound.length) report.push(`잡지식 시트에서 못 찾음: ${notFound.join(', ')}`);
    if (overflow.length) report.push(`빈 행 부족으로 못 넣은 질문 (사도(개수)): ${overflow.join(', ')}`);
    if (warnCells.length) report.push(`3점 답 2개 이상(첫 번째만 채움, 노랑 표시): ${warnCells.length}건`);
    ui.alert(report.join('\n\n'));
  } catch (e) {
    ui.alert(e.message);
  } finally {
    lock.releaseLock();
  }
}
