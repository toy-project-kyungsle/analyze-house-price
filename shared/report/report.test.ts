import { describe, expect, test } from 'vitest';
import type { Complex, Series } from '../types';
import { suggestLiquidity } from './checks';
import { emptyDraft, restoreDraft, splitNames, withArea, withoutPicks, withPick, withPrice } from './draft';
import { reportText } from './export';
import { environmentGrade, jobGrade, schoolGrade, transitGrade } from './grades';
import { buildReport, reportTitle } from './report';

describe('입지 등급 (가이드 예시)', () => {
  test('직장: 동대문구 146,383명 → B', () => {
    expect(jobGrade(146_383)).toBe('B');
    expect(jobGrade(300_000)).toBe('S');
    expect(jobGrade(200_000)).toBe('A');
    expect(jobGrade(99_999)).toBe('C');
    expect(jobGrade(null)).toBeNull();
  });

  test('교통: 강남 49 · 여의도 45 · 시청 32분 → A', () => {
    expect(transitGrade({ gangnam: 49, yeouido: 45, cityHall: 32 })).toBe('A');
  });

  test('교통: 강남 30분 이내 S, 부도심 30분 이내면 강남이 멀어도 A, 부도심 1시간 이내 B', () => {
    expect(transitGrade({ gangnam: 30, yeouido: 90, cityHall: 90 })).toBe('S');
    expect(transitGrade({ gangnam: 80, yeouido: 30, cityHall: 70 })).toBe('A');
    expect(transitGrade({ gangnam: 80, yeouido: 60, cityHall: 70 })).toBe('B');
    expect(transitGrade({ gangnam: 80, yeouido: 61, cityHall: 70 })).toBe('C');
  });

  test('교통: 한 곳이라도 비어 있으면 매기지 않는다', () => {
    expect(transitGrade({ gangnam: 20, yeouido: null, cityHall: 30 })).toBeNull();
  });

  test('학군: 63.8% → C, 95·90·85% 경계', () => {
    expect(schoolGrade(63.8)).toBe('C');
    expect(schoolGrade(95)).toBe('S');
    expect(schoolGrade(90)).toBe('A');
    expect(schoolGrade(85)).toBe('B');
  });

  test('환경: 백화점 1 + 대형마트 1 → A', () => {
    expect(environmentGrade({ departmentStores: 1, marts: 1 })).toBe('A');
    expect(environmentGrade({ departmentStores: 2, marts: 0 })).toBe('S');
    expect(environmentGrade({ departmentStores: 0, marts: 1 })).toBe('B');
    expect(environmentGrade({ departmentStores: 0, marts: 0 })).toBe('C');
  });
});

describe('보고서 입력', () => {
  test('이름 목록은 쉼표·가운뎃점·줄바꿈으로 나누고 없음은 세지 않는다', () => {
    expect(splitNames('롯데백화점 청량리점, 롯데마트 · 홈플러스\n')).toEqual(['롯데백화점 청량리점', '롯데마트', '홈플러스']);
    expect(splitNames('없음')).toEqual([]);
  });

  test('저장된 값을 되살릴 때 모르는 키는 버리고 타입이 틀리면 기본값을 쓴다', () => {
    const saved = {
      version: 1,
      unknown: 1,
      complex: { households: 319 },
      location: { workers: '많음', school: { name: '동대문중', achievement: 63.8 } },
      returns: { picks: { peak: '202207' } },
    };
    const d = restoreDraft(saved);
    expect(d.complex.households).toBe(319);
    expect(d.location.workers).toBeNull();
    expect(d.location.school).toEqual({ name: '동대문중', achievement: 63.8 });
    expect(d.location.transit).toEqual({ gangnam: null, yeouido: null, cityHall: null });
    expect(d.returns.picks).toEqual({ peak: '202207' });
    expect('unknown' in d).toBe(false);
  });

  test('버전이 다르거나 깨진 값이면 빈 보고서', () => {
    expect(restoreDraft({ version: 0 })).toEqual(emptyDraft());
    expect(restoreDraft('oops')).toEqual(emptyDraft());
  });

  test('평형을 바꾸면 시점·가격 수정만 버린다', () => {
    const d = emptyDraft();
    d.returns.area = '59.9';
    d.returns.picks = { peak: '202110' };
    d.returns.prices = { current: { sale: 100000 } };
    d.returns.reflection = '메모';
    const next = withArea(d, '84.9');
    expect(next.returns).toMatchObject({ area: '84.9', picks: {}, prices: {}, reflection: '메모' });
    expect(withArea(next, '84.9')).toBe(next);
  });

  test('시점을 고르면 그 시점의 가격 수정만 버리고, 자동으로 되돌리면 고른 시점의 수정을 버린다', () => {
    const d = emptyDraft();
    d.returns.prices = { peak: { sale: 1 }, trough: { sale: 2 }, current: { sale: 3 } };
    const picked = withPick(d, 'peak', '202110');
    expect(picked.returns.picks).toEqual({ peak: '202110' });
    expect(picked.returns.prices).toEqual({ trough: { sale: 2 }, current: { sale: 3 } });
    expect(d.returns.prices.peak).toEqual({ sale: 1 });
    const back = withoutPicks(withPick(picked, 'trough', '202301'));
    expect(back.returns.picks).toEqual({});
    expect(back.returns.prices).toEqual({ current: { sale: 3 } });
  });

  test('시세를 되돌려 고친 칸이 없어지면 시점째 지운다', () => {
    const d = withPrice(emptyDraft(), 'current', 'sale', 110000);
    expect(d.returns.prices).toEqual({ current: { sale: 110000 } });
    expect(withPrice(d, 'current', 'sale', undefined).returns.prices).toEqual({});
  });

  test('환금성은 300세대부터 O', () => {
    expect(suggestLiquidity(319)).toBe('O');
    expect(suggestLiquidity(299)).toBe('X');
    expect(suggestLiquidity(null)).toBeNull();
  });
});

const s = (entries: Record<string, number>): Series =>
  Object.fromEntries(Object.entries(entries).map(([ym, v]) => [ym, [v * 2, 2]]));

const complex: Complex = {
  key: '11230-1',
  name: '답십리대우',
  sido: '서울',
  sigungu: '동대문구',
  dong: '답십리동',
  jibun: '1000',
  year: 2002,
  types: [
    { area: 59.9, supply: null, S: s({ '202201': 60000 }), J: {} },
    {
      area: 84.9,
      supply: 105.8,
      S: s({ '202207': 97000, '202303': 85000, '202411': 100000 }),
      J: s({ '202207': 47000, '202303': 48000, '202411': 50000 }),
    },
  ],
};

describe('보고서 값', () => {
  test('제목은 동 + 단지명', () => {
    expect(reportTitle(complex)).toBe('답십리동 답십리대우 아파트 수익률 분석 보고서');
  });

  test('평형을 고르지 않으면 매매가 가장 많은 평형으로 전고점·전저점·현재와 수익률을 낸다', () => {
    const view = buildReport(complex, emptyDraft());
    expect(view.type.area).toBe(84.9);
    expect(view.areaLabel).toBe('32평');
    expect(view.points.peak).toMatchObject({ ym: '202207', sale: 97000, jeonse: 47000 });
    expect(view.points.trough).toMatchObject({ ym: '202303', sale: 85000, jeonse: 48000 });
    expect(view.points.current).toMatchObject({ ym: '202411', sale: 100000, jeonse: 50000 });
    const trough = view.returns.find((r) => r.buyAt === 'trough')!;
    expect(trough.invest).toMatchObject({ invest: 37000, profit: 15000 });
  });

  test('고친 현재 시세(네이버 호가)가 수익률에 바로 들어간다', () => {
    const d = emptyDraft();
    d.returns.prices = { current: { sale: 110000 } };
    const view = buildReport(complex, d);
    expect(view.points.current).toMatchObject({ sale: 110000, auto: { sale: 100000 } });
    expect(view.returns.find((r) => r.buyAt === 'peak')!.invest!.profit).toBe(13000);
  });

  test('환경 칸이 비어 있으면 등급을 매기지 않는다', () => {
    const d = emptyDraft();
    expect(buildReport(complex, d).grades.environment).toBeNull();
    d.location.environment.marts = '없음';
    expect(buildReport(complex, d).grades.environment).toBe('C');
  });

  test('제출용 글: 채운 칸은 가이드 형식대로, 빈 칸은 (작성 전)', () => {
    const d = emptyDraft();
    d.complex.households = 319;
    d.location.workers = 146383;
    d.location.environment = { departmentStores: '롯데백화점 청량리점', marts: '롯데마트' };
    const out = reportText(buildReport(complex, d), d);
    expect(out.startsWith('# 답십리동 답십리대우 아파트 수익률 분석 보고서\n\n')).toBe(true);
    expect(out).toContain('\n- 세대수 : 319세대\n');
    expect(out).toContain('\n- 동대문구 종사자수 : 146,383명\n');
    expect(out).toContain('\n- 동대문구 직장 등급 : B등급\n');
    expect(out).toContain('\n- 환경 : 롯데백화점 청량리점, 롯데마트, A등급\n');
    expect(out).toContain('\n- 강남역 : (작성 전)\n');
    expect(out).toContain('\n- 5년 내 저점 매입시: 2023.03 매매 8억 5,000만, 전세 4억 8,000만\n');
    expect(out).toContain('\n- **환금성** (팔고 싶을 때 팔 수 있는가) : (작성 전)\n');
    expect(out).toContain('\n### 입지분석한 아파트 가치판단\n\n(작성 전)\n');
  });

  test('제출용 글은 마크다운: 제목 #, PART ##, 항목 ###이 빈 줄로 떨어져 있다', () => {
    const d = emptyDraft();
    d.location.opinion = '역세권 대단지.\n  학군은 아쉽다.\n';
    d.conclusion.notes.value = '주변보다\n싸다';
    const out = reportText(buildReport(complex, d), d);
    const headings = out.split('\n').filter((l) => l.startsWith('#'));
    expect(headings.filter((h) => h.startsWith('# '))).toHaveLength(1);
    expect(headings.filter((h) => h.startsWith('## ')).map((h) => h.slice(3, 8))).toEqual(['1) 단지', 'PART1', 'PART2', 'PART3']);
    expect(headings).toContain('### 1. 직장 (기준: 종사자수)');
    for (const h of headings) expect(out).toContain(`\n\n${h}\n\n`.slice(h.startsWith('# ') ? 2 : 0));
    // 서술형은 줄마다 문단, 목록 값은 한 줄
    expect(out).toContain('### 입지분석한 아파트 가치판단\n\n역세권 대단지.\n\n학군은 아쉽다.\n\n###');
    expect(out).toContain('- **가치/저평가** (가치판단, 비교평가) : 주변보다 싸다\n');
  });
});

describe('기본값 채우기', () => {
  test('빈 칸만 기본값으로 채우고, 사람이 적은 값은 그대로 둔다', async () => {
    const { withDefaults } = await import('./defaults');
    const { emptyDraft } = await import('./draft');
    const d = emptyDraft();
    d.location.transit.gangnam = 40;
    d.location.environment.marts = '없음';
    const filled = withDefaults(d, {
      households: 319,
      transit: { gangnam: 49, yeouido: 45 },
      schoolName: '동대문중학교',
      departmentStores: '롯데백화점 청량리점',
      marts: '롯데마트 청량리점',
    });
    expect(filled.complex.households).toBe(319);
    expect(filled.location.transit).toEqual({ gangnam: 40, yeouido: 45, cityHall: null });
    expect(filled.location.school.name).toBe('동대문중학교');
    expect(filled.location.environment).toEqual({ departmentStores: '롯데백화점 청량리점', marts: '없음' });
    expect(d.complex.households).toBeNull();
  });
});

describe('투자 결론 글', () => {
  test('항목마다 O/X와 한 줄 이유를 함께 쓴다', async () => {
    const { reportText } = await import('./export');
    const { buildReport } = await import('./report');
    const { emptyDraft } = await import('./draft');
    const d = emptyDraft();
    d.conclusion.checks.liquidity = 'O';
    d.conclusion.notes.liquidity = '1,000세대 이상 대단지';
    d.conclusion.notes.risk = '입주물량 확인 필요';
    const text = reportText(buildReport(complex, d), d);
    expect(text).toContain('- **환금성** (팔고 싶을 때 팔 수 있는가) : O, 1,000세대 이상 대단지');
    expect(text).toContain('- **리스크 대비** (역전세 대비가 가능한가) : 입주물량 확인 필요');
    expect(text).not.toContain('작성하면서 느낀점');
  });
});

describe('공급 (가이드 예시: 군포시)', async () => {
  const { analyzeSupply, defaultSupplyStart, ratioLabel } = await import('./supply');
  const { supplyGrade } = await import('./grades');
  const gunpo = { 2027: 640, 2028: 1574, 2029: 1889 };

  test('인구 248,585명 · 3년 4,103세대 → 적정수요 1,243 · 연평균 1,368 · 1.1배 · B', () => {
    const s = analyzeSupply(248_585, gunpo, 2027);
    expect(s).toMatchObject({ years: [2027, 2028, 2029], demand: 1243, total: 4103, average: 1368 });
    expect(ratioLabel(s.ratio!)).toBe('1.1배');
    expect(supplyGrade(s.ratio)).toBe('B');
  });

  test('등급 경계: 0.5배 이하 S, 1배 이내 A, 2배 이내 B, 넘으면 C', () => {
    expect(supplyGrade(0.5)).toBe('S');
    expect(supplyGrade(0.51)).toBe('A');
    expect(supplyGrade(1)).toBe('A');
    expect(supplyGrade(1.01)).toBe('B');
    expect(supplyGrade(2)).toBe('B');
    expect(supplyGrade(2.01)).toBe('C');
    expect(supplyGrade(null)).toBeNull();
  });

  test('한 해라도 비거나 인구수가 없으면 합계·배율을 내지 않는다', () => {
    expect(analyzeSupply(248_585, { 2027: 640, 2028: 1574 }, 2027)).toMatchObject({ demand: 1243, total: null, ratio: null });
    expect(analyzeSupply(null, gunpo, 2027)).toMatchObject({ demand: null, total: 4103, ratio: null });
  });

  test('입주가 없는 해는 0으로 적으면 센다', () => {
    expect(analyzeSupply(100_000, { 2027: 0, 2028: 0, 2029: 300 }, 2027)).toMatchObject({ total: 300, average: 100, ratio: 0.2 });
  });

  test('10월부터는 올해가 거의 지났다고 보고 다음 해부터 센다', () => {
    expect(defaultSupplyStart('202612')).toBe(2027);
    expect(defaultSupplyStart('202610')).toBe(2027);
    expect(defaultSupplyStart('202609')).toBe(2026);
    expect(defaultSupplyStart('202701')).toBe(2027);
  });

  test('배율이 소수 한 자리로 등급 경계처럼 보이면 한 자리 더 보여 준다', () => {
    expect(ratioLabel(1.04)).toBe('1.04배');
    expect(ratioLabel(0.96)).toBe('0.96배');
    expect(ratioLabel(1.001)).toBe('1.0배');
    expect(ratioLabel(2.6)).toBe('2.6배');
  });

  test('시작 해를 바꿔도 겹치는 해의 입주량은 남고, 예전 저장값(공급 없음)도 열린다', () => {
    const saved = { version: 1, location: { supply: { population: 248585, startYear: 2026, moveIns: { 2027: 640, 2028: '많음', abc: 3 } } } };
    expect(restoreDraft(saved).location.supply).toEqual({ population: 248585, startYear: 2026, moveIns: { 2027: 640 } });
    expect(restoreDraft({ version: 1, location: {} }).location.supply).toEqual({ population: null, startYear: null, moveIns: {} });
    const d = emptyDraft();
    d.location.supply = { population: 248_585, startYear: 2026, moveIns: gunpo };
    expect(buildReport(complex, d).supply.moveIns).toEqual([null, 640, 1574]);
  });

  test('제출용 글에 가이드의 여섯 줄을 그대로 쓴다', () => {
    const d = emptyDraft();
    d.location.supply = { population: 248_585, startYear: null, moveIns: gunpo };
    const text = reportText(buildReport(complex, d, '202612'), d);
    expect(text).toContain('### 5. 공급 (기준: 연 적정수요 대비 연평균 입주량)');
    expect(text).toContain('인구수 : 248,585명');
    expect(text).toContain('- 연 적정수요(인구수 x 0.5%) : 248,585 x 0.005 = 1,243세대');
    expect(text).toContain('- 3년 입주량 합계(2027~2029년) : 4,103세대 (2027년 640세대 + 2028년 1,574세대 + 2029년 1,889세대)');
    expect(text).toContain('- 연 평균 입주량 : 4,103세대 ÷ 3년 = 연평균 1,368세대');
    expect(text).toContain('- 연 적정수요 대비 연평균 입주량 : 1,368 ÷ 1,243 = 1.1배');
    expect(text).toContain('- 공급 등급 : B등급');
    expect(text).toContain('- 등급 기준 : 연 적정수요 대비 S 0.5배 이하 / A 0.5배 초과 ~ 1배 이내 / B 1배 초과 ~ 2배 이내 / C 2배 초과');
    expect(text.indexOf('### 5. 공급')).toBeLessThan(text.indexOf('### 입지분석한 아파트 가치판단'));
  });

  test('비어 있으면 (작성 전)으로 남긴다', () => {
    const d = emptyDraft();
    const text = reportText(buildReport(complex, d, '202612'), d);
    expect(text).toContain('- 3년 입주량 합계(2027~2029년) : (작성 전) (2027년 (작성 전) + 2028년 (작성 전) + 2029년 (작성 전))');
    expect(text).toContain('- 공급 등급 : (작성 전)');
  });
});

describe('공급 자동 값', () => {
  test('사람이 적은 해만 그 값을 쓰고, 나머지 해와 인구수는 부동산지인 값으로 채운다', async () => {
    const { withDefaults } = await import('./defaults');
    const d = emptyDraft();
    d.location.supply.moveIns = { 2028: 1600 };
    const filled = withDefaults(d, { population: 248_585, moveIns: { 2027: 640, 2028: 1574, 2029: 1889 } });
    expect(filled.location.supply.population).toBe(248_585);
    expect(filled.location.supply.moveIns).toEqual({ 2027: 640, 2028: 1600, 2029: 1889 });
    const s = buildReport(complex, filled, '202612').supply;
    expect(s).toMatchObject({ demand: 1243, total: 4129, average: 1376 });
    expect(d.location.supply.population).toBeNull(); // draft는 그대로
  });
});
