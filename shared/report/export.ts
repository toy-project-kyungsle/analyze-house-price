// 제출용 글. 노션·과제 게시판에 붙여 넣으면 제목과 목록이 살도록 마크다운으로 쓴다.
// 가이드의 순서와 문구를 따른다: 제목 #, PART ##, 항목 ###, 값은 - 목록.
// 비어 있는 칸은 '(작성 전)'으로 남겨 무엇이 빠졌는지 보이게 한다.

import { eok, manwon, pct, ratio } from '../format';
import { ymLabel } from '../month';
import { CHECKS } from './checks';
import { CRITERIA, criteriaLine } from './criteria';
import type { ReportDraft } from './draft';
import type { Grade } from './grades';
import type { PricePoint } from './prices';
import type { ReportView } from './report';

const TODO = '(작성 전)';

/** 목록 한 줄에 들어갈 값: 줄바꿈이 있으면 목록이 끊기니 한 줄로 */
const inline = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
/** 서술형 칸: 줄마다 문단으로 나눈다(마크다운은 줄 하나만 바꾸면 앞 줄에 붙는다) */
const paragraphs = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n\n') || TODO;
const num = (n: number | null, unit: string) => (n === null ? TODO : `${manwon(n)}${unit}`);
const grade = (g: Grade | null) => (g ? `${g}등급` : '');
const joinFilled = (...parts: string[]) => parts.map(inline).filter(Boolean).join(', ') || TODO;

function priceLine(label: string, p: PricePoint | null, withYm: boolean): string {
  if (!p) return `- ${label}: 매매 거래 없음`;
  const when = withYm ? `${ymLabel(p.ym)} ` : '';
  const jeonse = p.jeonse === null ? '전세 거래 없음' : `전세 ${eok(p.jeonse)}`;
  return `- ${label}: ${when}매매 ${eok(p.sale)}, ${jeonse}`;
}

/** 마크다운 블록(제목·목록·문단)을 빈 줄로 잇는다 */
const blocks = (...bs: (string | string[])[]) => bs.map((b) => (Array.isArray(b) ? b.join('\n') : b)).join('\n\n');

export function reportText(view: ReportView, draft: ReportDraft): string {
  const { complex, grades } = view;
  const loc = draft.location;
  const t = loc.transit;
  const minutes = (n: number | null) => (n === null ? TODO : `${n}분`);

  return blocks(
    `# ${view.title}`,
    `## 1) 단지명 : ${complex.dong} ${complex.name}`,
    [
      `- 연식 : ${complex.year ? `${complex.year}년식` : TODO}`,
      `- 세대수 : ${num(draft.complex.households, '세대')}`,
      `- 위치 : ${complex.sido} ${complex.sigungu} ${complex.dong}${complex.jibun ? ` ${complex.jibun}` : ''}`,
    ],

    '## PART1. 입지분석 (1주차)',
    '### 1. 직장 (기준: 종사자수)',
    [
      `- ${complex.sigungu} 종사자수 : ${num(loc.workers, '명')}`,
      `- ${complex.sigungu} 직장 등급 : ${grade(grades.job) || TODO}`,
      `- 등급 기준 : ${criteriaLine(CRITERIA.job)}`,
    ],
    '### 2. 교통 (기준: 주요 업무지구까지 이동시간)',
    [
      `- 강남역 : ${minutes(t.gangnam)}`,
      `- 여의도역 : ${minutes(t.yeouido)}`,
      `- 시청역 : ${minutes(t.cityHall)}`,
      `- 교통등급 : ${grade(grades.transit) || TODO}`,
      `- 등급 기준 : ${criteriaLine(CRITERIA.transit)}`,
    ],
    '### 3. 학군 (기준: 인근 중학교 학업성취도)',
    [
      `- 학군 : ${joinFilled(
        loc.school.name,
        loc.school.achievement === null ? '' : `${loc.school.achievement}%`,
        grade(grades.school),
      )}`,
      `- 등급 기준 : 학업성취도 ${criteriaLine(CRITERIA.school)}`,
    ],
    '### 4. 환경 (기준: 주변 1km 내 편의시설)',
    [
      `- 환경 : ${joinFilled(...view.departmentStores, ...view.marts, grade(grades.environment))}`,
      `- 등급 기준 : ${criteriaLine(CRITERIA.environment)}`,
    ],
    '### 입지분석한 아파트 가치판단',
    paragraphs(loc.opinion),
    '### 이번 주 나의 생각과 느낀점',
    paragraphs(loc.reflection),

    '## PART2. 수익률 분석 (2주차)',
    `### 1) 수익률 분석 (${complex.name} ${view.areaLabel}, 전용 ${view.type.area}㎡)`,
    returnLines(view),
    '### 2) 5년 간 시세 변화',
    [
      priceLine(`현재 시세 (${view.areaLabel})`, view.points.current, false),
      priceLine('5년 내 고점 매입시', view.points.peak, true),
      priceLine('5년 내 저점 매입시', view.points.trough, true),
    ],
    '### 3) 수익률 분석 후 나의 생각과 느낀점',
    paragraphs(draft.returns.reflection),

    '## PART3. 투자 결론 (3주차)',
    '### 1) 투자 결론 (각 항목별 평가)',
    CHECKS.map((c) => {
      const { checks, notes } = draft.conclusion;
      return `- **${c.title}** (${c.question}) : ${joinFilled(checks[c.key] ?? '', notes[c.key])}`;
    }),
    '### 2) 나의 투자 결론(매수 여부)',
    paragraphs(draft.conclusion.decision),
  );
}

function returnLines(view: ReportView): string[] {
  if (!view.returns.length) return ['- 매매 거래가 없어 계산할 수 없음'];
  return view.returns.map((r) => {
    const p = view.points[r.buyAt]!;
    const name = r.buyAt === 'peak' ? '전고점' : '전저점';
    const invest = r.invest
      ? `투자(전세 끼고) 투자금 ${eok(r.invest.invest)} · 수익률 ${pct(r.invest.rate)} · 전세가율 ${ratio(r.invest.jeonseRatio)}`
      : '투자(전세 끼고) 전세 거래 없음';
    const home = `내집마련 자기자본 ${eok(r.home.equity)} · 수익률 ${pct(r.home.rate)}`;
    return `- ${name}(${ymLabel(p.ym)}) ${eok(p.sale)}에 샀다면: ${invest} / ${home}`;
  });
}
