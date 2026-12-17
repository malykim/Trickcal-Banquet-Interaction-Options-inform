/**
 * 트릭컬 연회장 공략집 - 구글 시트용 Apps Script
 *
 * 설치: 시트 메뉴 [확장 프로그램] > [Apps Script] 에 이 파일 내용 붙여넣고 저장.
 * 시트를 새로고침하면 상단 메뉴에 "연회 도구"가 생김.
 *
 * 기능
 *  1. 사도 목록 정렬: 목록 탭을 성격 → 성급 → 가나다 순으로 재정렬
 *  2. 간소화 대사 탭 생성: 정렬된 목록 순서로 [사도명 | 성격 | 질문 | 3점 답] 탭 생성
 */

const CONFIG = {
  LIST_SHEET: '시트 5',               // 사도 목록 탭 (A 이름 | B 성급 | C 성격, 헤더 없음)
  SOURCE_SHEET: '연회장 대사 및 호감도', // 기존 대사 탭 (A 사도명 | B 대사 | C 선택지 | D 호감도 | E 성격)
  OUTPUT_SHEET: '대사(간소화)',         // 생성할 간소화 탭
  ROWS_PER_APOSTLE: 20,               // 사도당 최소 행 수 (빈 입력칸 포함)
};

const TYPE_ORDER = ['공명', '순수', '냉정', '광기', '활발', '우울'];
const GRADE_ORDER = ['엘다인', '3성', '2,1성'];
const OUTPUT_HEADER = ['사도명', '성격', '질문', '3점 답'];
const WARN_COLOR = '#fff59d';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('연회 도구')
    .addItem('1. 사도 목록 정렬', 'sortApostleList')
    .addItem('2. 간소화 대사 탭 생성', 'buildSimplifiedSheet')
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

// ---------- 1. 사도 목록 정렬 ----------

function sortApostleList() {
  const ui = SpreadsheetApp.getUi();
  try {
    const sorted = sortApostles_(readApostleList_());
    // 기존 형식 유지: 성급·성격은 바로 윗 행과 다를 때만 기입
    let prevGrade = '';
    let prevType = '';
    const rows = sorted.map((a) => {
      const row = [a.name, a.grade !== prevGrade ? a.grade : '', a.type !== prevType ? a.type : ''];
      prevGrade = a.grade;
      prevType = a.type;
      return row;
    });

    const sheet = getSheetOrThrow_(CONFIG.LIST_SHEET);
    sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 3).clearContent();
    sheet.getRange(1, 1, rows.length, 3).setValues(rows);
    ui.alert(`정렬 완료: ${rows.length}명`);
  } catch (e) {
    ui.alert(e.message);
  }
}

// ---------- 2. 간소화 대사 탭 생성 ----------

/**
 * 기존 대사 탭 읽기.
 * 반환: Map<사도명, Array<{ question, answers: string[] }>> (질문 순서 유지)
 */
function readSourceDialogues_() {
  const values = getSheetOrThrow_(CONFIG.SOURCE_SHEET).getDataRange().getValues();
  const byName = new Map();
  let name = '';
  let current = null;
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (cellText_(row[0])) name = cellText_(row[0]);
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

function buildSimplifiedSheet() {
  const ui = SpreadsheetApp.getUi();
  try {
    const apostles = sortApostles_(readApostleList_());
    const dialogues = readSourceDialogues_();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let out = ss.getSheetByName(CONFIG.OUTPUT_SHEET);
    if (out) {
      const res = ui.alert(`"${CONFIG.OUTPUT_SHEET}" 탭 이미 있음. 덮어쓸까요?`, ui.ButtonSet.YES_NO);
      if (res !== ui.Button.YES) return;
      out.clear();
    } else {
      out = ss.insertSheet(CONFIG.OUTPUT_SHEET);
    }

    const rows = [OUTPUT_HEADER];
    const colors = [[null, null, null, null]];
    const boundaryRanges = []; // 사도 마지막 행 (굵은 아래 테두리)
    const emptyApostles = [];
    const multiAnswer = [];

    for (const a of apostles) {
      const questions = dialogues.get(a.name) || [];
      if (!questions.length) emptyApostles.push(a.name);
      let count = 0;
      // 사도명·성격은 사도 첫 행에만 기입
      const label = () => (count === 0 ? [a.name, a.type] : ['', '']);
      for (const q of questions) {
        const answers = q.answers.length ? q.answers : [''];
        const color = answers.length > 1 ? WARN_COLOR : null;
        if (answers.length > 1) multiAnswer.push(`${a.name}: ${q.question}`);
        for (const ans of answers) {
          rows.push([...label(), q.question, ans]);
          colors.push([color, color, color, color]);
          count++;
        }
      }
      // 입력칸: 최소 행 수까지 빈 질문 행 추가
      for (; count < CONFIG.ROWS_PER_APOSTLE; count++) {
        rows.push([...label(), '', '']);
        colors.push([null, null, null, null]);
      }
      boundaryRanges.push(`A${rows.length}:D${rows.length}`);
    }

    out.getRange(1, 1, rows.length, OUTPUT_HEADER.length).setValues(rows);
    out.getRange(1, 1, colors.length, OUTPUT_HEADER.length).setBackgrounds(colors);
    out.getRange(1, 1, 1, OUTPUT_HEADER.length).setFontWeight('bold');
    out.getRangeList(boundaryRanges)
      .setBorder(null, null, true, null, null, null, '#000000', SpreadsheetApp.BorderStyle.SOLID_THICK);
    out.setFrozenRows(1);

    const listed = new Set(apostles.map((a) => a.name));
    const notListed = [...dialogues.keys()].filter((n) => !listed.has(n));

    const report = [`생성 완료: ${apostles.length}명, ${rows.length - 1}행`];
    if (emptyApostles.length) report.push(`대사 없음(빈 입력칸): ${emptyApostles.join(', ')}`);
    if (notListed.length) report.push(`목록에 없어 제외됨: ${notListed.join(', ')}`);
    if (multiAnswer.length) report.push(`3점 답 2개 이상(노랑 표시): ${multiAnswer.length}건`);
    ui.alert(report.join('\n\n'));
  } catch (e) {
    ui.alert(e.message);
  }
}
