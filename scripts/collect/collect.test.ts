import { describe, expect, test } from 'vitest';
import { isResidentialCommon, matchSupply } from './supply';
import { applyMonth, normDong } from './transactions';
import type { RegionStore } from './store';

// 실제 건축물대장 응답에서 가져온 호 하나씩
const doosan = [
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '전유', mainPurpsCdNm: '아파트', etcPurps: '아파트', area: 59.96 },
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '아파트', etcPurps: '계단실,엘리베이터', area: 19.23 },
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '부대시설', etcPurps: '지하대피소', area: 5.92 },
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '아파트', etcPurps: '관리사무소,창고', area: 0.17 },
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '아파트', etcPurps: '노인정,유아원,주민공동시설', area: 1 },
  { dongNm: '108동', hoNm: '1201호', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '연립주택', etcPurps: '지하주차장', area: 17.49 },
];
const hanyang = [
  { dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '전유', mainPurpsCdNm: '아파트', etcPurps: '공동주택(아파트)', area: 84.97 },
  { dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '아파트', etcPurps: '벽체', area: 7.32 },
  { dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '아파트', etcPurps: '계단실,승강기,홀', area: 27.28 },
  { dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '부대시설', etcPurps: '계단실,창고', area: 0.65 },
  { dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '부대시설', etcPurps: '지하주차장', area: 43.46 },
  {
    dongNm: '102동', hoNm: '4502', exposPubuseGbCdNm: '공용', mainPurpsCdNm: '복리시설',
    etcPurps: '주민공동시설,스카이라운지,작은도서관,경로당,계단실,승강기홀', area: 2.58,
  },
];

describe('공급면적', () => {
  test('주거공용만 더한다: 계단실·승강기·벽체 O, 주차장·관리사무소·부대시설 X', () => {
    expect(doosan.filter(isResidentialCommon).map((r) => r.etcPurps)).toEqual(['계단실,엘리베이터']);
    expect(hanyang.filter(isResidentialCommon).map((r) => r.etcPurps)).toEqual(['벽체', '계단실,승강기,홀']);
  });
  test('같은 전용면적 호의 전유 + 주거공용', () => {
    expect(matchSupply(doosan, 59.96)).toBe(79.19);
    expect(matchSupply(hanyang, 84.97)).toBe(119.57);
  });
  test('전용면적이 다르거나 공용이 없으면 null', () => {
    expect(matchSupply(doosan, 84.97)).toBeNull();
    expect(matchSupply(doosan.slice(0, 1), 59.96)).toBeNull();
  });
});

test('동 이름 맞추기', () => {
  expect(normDong('101')).toBe('101동');
  expect(normDong('306동')).toBe('306동');
  expect(normDong('비젼 아파트 102')).toBe('102동');
  expect(normDong('')).toBeNull();
  expect(normDong('A')).toBeNull();
});

describe('한 달치 묶기', () => {
  const empty = (): RegionStore => ({ code: '11230', complexes: {}, months: { S: {}, J: {} }, fetched: { S: {}, J: {} } });
  const trade = (o: Record<string, string>) => ({
    aptSeq: '11230-1', aptNm: '테스트', umdNm: '답십리동', umdCd: '10500', bonbun: '0990', bubun: '0000', landCd: '1',
    excluUseAr: '59.96', dealAmount: '70,000', cdealType: '', aptDong: '101', buildYear: '2000', ...o,
  });

  test('매매: 해제 거래는 빼고, 단지·전용면적별 합계와 건수', () => {
    const s = empty();
    applyMonth(s, 'S', '202410', [trade({}), trade({ dealAmount: '72,000', aptDong: '102동' }), trade({ cdealType: 'O' })]);
    expect(s.months.S['202410']).toEqual({ '11230-1': { '59.96': [142000, 2] } });
    expect(s.complexes['11230-1']).toMatchObject({ umdCd: '10500', bonbun: '0990', dongs: { '59.96': ['101동', '102동'] } });
  });

  test('전월세: 월세 0인 전세만', () => {
    const s = empty();
    const rent = (deposit: string, monthlyRent: string) => ({ aptSeq: '11230-1', aptNm: '테스트', umdNm: '답십리동', excluUseAr: '59.9600', deposit, monthlyRent });
    applyMonth(s, 'J', '202410', [rent('40,000', '0'), rent('10,000', '120'), rent('42,000', '0')]);
    expect(s.months.J['202410']).toEqual({ '11230-1': { '59.96': [82000, 2] } });
  });

  test('같은 달을 다시 받으면 통째로 바꾼다', () => {
    const s = empty();
    applyMonth(s, 'S', '202410', [trade({}), trade({})]);
    applyMonth(s, 'S', '202410', [trade({})]);
    expect(s.months.S['202410']['11230-1']['59.96']).toEqual([70000, 1]);
  });
});

describe('응답 판정', async () => {
  const { judge } = await import('./client');
  test('초당 제한(23)은 쉬었다 다시, 하루 한도(22)는 멈춤', () => {
    const perSecond = '{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"errMsg":"LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND_EXCEEDS_ERROR","returnReasonCode":"23"}}}';
    const daily = '<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</errMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>';
    expect(judge(429, perSecond)).toBe('throttle');
    expect(judge(200, daily)).toBe('quota');
  });
  test('미등록 키는 키 오류, 정상 코드는 통과', () => {
    expect(judge(403, '<returnReasonCode>30</returnReasonCode>')).toBe('key');
    expect(judge(200, '<resultCode>000</resultCode>')).toBe('ok');
    expect(judge(200, '{"response":{"header":{"resultCode":"00"}}}')).toBe('ok');
    expect(judge(502, '')).toBe('retry');
  });
});

describe('평형 합치기', async () => {
  const { mergeTypes } = await import('./build');
  const t = (area: number, n: number, supply: number | null = null) => ({ area, supply, S: { '202401': [n * 1000, n] as [number, number] }, J: {} });
  const view = (xs: ReturnType<typeof mergeTypes>) => xs.map((m) => [m.area, m.S['202401'][1]]);

  test('1㎡ 미만 간격은 합치고, 대표 면적은 거래가 가장 많은 면적', () => {
    // 상계주공2(고층) 37.46과 정수로 신고된 38
    expect(view(mergeTypes([t(37.46, 9), t(38, 2), t(41.3, 6)]))).toEqual([[37.46, 11], [41.3, 6]]);
  });
  test('묶음 폭이 2㎡를 넘으면 사슬처럼 이어 붙이지 않는다', () => {
    expect(view(mergeTypes([t(80, 9), t(80.9, 9), t(81.8, 9), t(82.7, 9)]))).toEqual([[80, 27], [82.7, 9]]);
  });
  test('평 표시가 같고 한쪽이 5건 미만이면 2.5㎡ 안에서 합친다', () => {
    // 21평 21평 21평 22평 22평으로 보이던 2021년 단지
    const xs = mergeTypes([t(58.93, 1), t(59.9, 3), t(61.07, 1), t(62.15, 4), t(63.06, 3)]);
    expect(new Set(xs.map((x) => x.area)).size).toBe(xs.length);
    expect(xs.length).toBeLessThanOrEqual(3);
    expect(xs.reduce((a, x) => a + x.S['202401'][1], 0)).toBe(12);
  });
  test('거래가 충분한 서로 다른 평형은 그대로 둔다', () => {
    expect(view(mergeTypes([t(59.97, 50), t(84.98, 80)]))).toEqual([[59.97, 50], [84.98, 80]]);
  });
});

test('단지 이름은 더 최근 거래일 때만 바꾼다', () => {
  const s: RegionStore = { code: '11230', complexes: {}, months: { S: {}, J: {} }, fetched: { S: {}, J: {} } };
  const t = (name: string) => ({ aptSeq: '11230-9', aptNm: name, umdNm: '답십리동', excluUseAr: '84.97', dealAmount: '90,000', cdealType: '' });
  applyMonth(s, 'S', '202610', [t('새이름')]);
  applyMonth(s, 'S', '202101', [t('옛이름')]);
  expect(s.complexes['11230-9'].name).toBe('새이름');
  applyMonth(s, 'J', '202610', [{ ...t('전세쪽이름'), deposit: '50,000', monthlyRent: '0' }]);
  expect(s.complexes['11230-9'].name).toBe('새이름'); // 같은 달이면 매매를 믿는다
});

describe('거르기 규칙 2', () => {
  const empty = (): RegionStore => ({ code: '11230', complexes: {}, months: { S: {}, J: {} }, fetched: { S: {}, J: {} } });
  const base = { aptSeq: '11230-1', aptNm: '테스트', umdNm: '답십리동', excluUseAr: '59.96' };

  test('매매 직거래는 뺀다', () => {
    const s = empty();
    applyMonth(s, 'S', '202404', [
      { ...base, dealAmount: '60,000', dealingGbn: '중개거래' },
      { ...base, dealAmount: '30,000', dealingGbn: '직거래' },
    ]);
    expect(s.months.S['202404']['11230-1']['59.96']).toEqual([60000, 1]);
  });

  test('전세 갱신계약은 빼고, 구분이 없는 계약(2021.06 전)은 둔다', () => {
    const s = empty();
    const rent = (deposit: string, contractType: string) => ({ ...base, deposit, monthlyRent: '0', contractType });
    applyMonth(s, 'J', '202404', [rent('40,000', '신규'), rent('36,000', '갱신'), rent('41,000', '')]);
    expect(s.months.J['202404']['11230-1']['59.96']).toEqual([81000, 2]);
  });

  test('예전 규칙으로 받은 달은 다시 받는다(최근 달 다음 순서)', async () => {
    const { plan } = await import('./plan');
    const old = new Date('2026-12-01').toISOString();
    const s: RegionStore = {
      code: '11230', complexes: {}, months: { S: {}, J: {} },
      fetched: { S: { '202611': old, '202612': old, '202401': old }, J: {} },
      rule: { S: { '202401': 1 }, J: {} },
    };
    const tasks = plan([s], 'S', '202401', '202612', Date.parse('2026-12-09'));
    expect(tasks.filter((t) => t.why !== 'backfill').map((t) => `${t.why}:${t.ym}`)).toEqual([
      'recent:202612', 'recent:202611', 'rule:202401',
    ]);
  });
});

describe('갈라진 단지 묶기', async () => {
  const { splitGroups, stripSplitTags } = await import('./build');
  const it = (name: string, year: number, jibun: string, dong = '상계동', code = '11350') => ({ seq: `${name}|${jibun}`, code, meta: { name, umdNm: dong, year, jibun } });
  const together = (...xs: ReturnType<typeof it>[]) => splitGroups(xs).length === 1;

  test('수집할 때 이름에서 고층/저층을 뺀다', async () => {
    const { cleanName } = await import('./names');
    expect(cleanName('상계주공2(고층)')).toBe('상계주공2');
    expect(cleanName('개운저층')).toBe('개운');
    expect(cleanName('저층주공8')).toBe('주공8');
    expect(cleanName('샛별한양6(고층1109-4)')).toBe('샛별한양6(1109-4)');
    expect(cleanName('현대4차저층(51~56동)')).toBe('현대4차(51~56동)');
    expect(cleanName('고층')).toBe('고층'); // 이름이 비면 그대로
    const s: RegionStore = { code: '11350', complexes: {}, months: { S: {}, J: {} }, fetched: { S: {}, J: {} } };
    applyMonth(s, 'S', '202610', [{ aptSeq: '11350-36', aptNm: '상계주공2(고층)', umdNm: '상계동', excluUseAr: '58.01', dealAmount: '60,000' }]);
    expect(s.complexes['11350-36']).toMatchObject({ name: '상계주공2', rawName: '상계주공2(고층)', floorTag: true });
  });
  test('꼬리표 떼기', () => {
    expect(stripSplitTags('상계주공2(고층)')).toBe('상계주공2');
    expect(stripSplitTags('개운고층')).toBe('개운');
    expect(stripSplitTags('샛별한양6(고층1109-4)')).toBe('샛별한양6');
    expect(stripSplitTags('현대4차저층(51~56동)')).toBe('현대4차');
    expect(stripSplitTags('저층주공8')).toBe('저층주공8'); // 맨 앞은 이름의 일부
    expect(stripSplitTags('강촌마을(동아)')).toBe('강촌마을(동아)');
  });
  test('고층/저층·동·지번 꼬리표는 묶는다', () => {
    expect(together(it('상계주공2(고층)', 1987, '740'), it('상계주공2(저층)', 1987, '740'))).toBe(true);
    expect(together(it('가나3차(101동)', 1990, '1'), it('가나3차(102동)', 1990, '1'))).toBe(true);
    expect(together(it('강서센트레빌3차(894-0)', 2009, '894'), it('강서센트레빌3차', 2009, '894'))).toBe(true);
  });
  test('준공연도가 달라도 본번이 같으면 묶는다', () => {
    expect(together(it('군자주공15(고층)', 1993, '1080'), it('군자주공15(저층)', 1992, '1080'))).toBe(true);
    expect(together(it('개운고층', 1990, '889-1'), it('개운저층', 1988, '889-2'))).toBe(true);
  });
  test('둘 다 고층/저층이 붙어 있었으면 연도·본번이 달라도 묶는다', () => {
    expect(together(it('풍림(저층)', 1994, '385'), it('풍림고층', 1996, '405-1'))).toBe(true);
  });
  test('그 밖에는 연도도 본번도 다르면 묶지 않는다', () => {
    expect(together(it('삼성(101동)', 1985, '10'), it('삼성', 2010, '55'))).toBe(false);
  });
  test('건설사·단지·차수 괄호, 지번뿐인 이름, 다른 동은 묶지 않는다', () => {
    expect(together(it('강촌마을(동아)', 1993, '1'), it('강촌마을(라이프)', 1993, '1'))).toBe(false);
    expect(together(it('강남마을자연앤(4단지)', 2002, '1'), it('강남마을자연앤(6단지)', 2002, '1'))).toBe(false);
    expect(together(it('(432-904)', 2000, '432'), it('(432-905)', 2000, '432'))).toBe(false);
    expect(together(it('삼성', 1990, '1'), it('삼성', 1990, '1', '중계동'))).toBe(false);
  });
});

describe('세대수', async () => {
  const { recapHouseholds, titleHouseholds, itemsOf } = await import('./households');
  const { householdsOf } = await import('./build');
  test('총괄표제부 세대수를 쓴다', () => {
    expect(recapHouseholds([{ hhldCnt: 1006 }])).toBe(1006);
    expect(recapHouseholds([{ hhldCnt: '0' }])).toBeNull();
  });
  test('표제부는 공동주택 건물만 더한다', () => {
    const rows = [
      { mainPurpsCdNm: '공동주택', hhldCnt: 120 },
      { mainPurpsCdNm: '공동주택', hhldCnt: '98' },
      { mainPurpsCdNm: '제2종근린생활시설', hhldCnt: 0 },
    ];
    expect(titleHouseholds(rows)).toBe(218);
  });
  test('응답 item이 하나면 객체, 없으면 빈 값으로 온다', () => {
    expect(itemsOf(JSON.stringify({ response: { body: { items: { item: { hhldCnt: 3 } } } } }))).toEqual([{ hhldCnt: 3 }]);
    expect(itemsOf(JSON.stringify({ response: { body: { items: '' } } }))).toEqual([]);
  });
  test('묶인 단지는 지번이 다른 것만 더한다', () => {
    const at = '2026-12-13';
    const store = { a: { v: 300, at }, b: { v: 300, at }, c: { v: 120, at } };
    const m = (seq: string, jibun: string) => ({ seq, src: { meta: { jibun } } });
    expect(householdsOf([m('a', '740'), m('b', '740'), m('c', '741')], store)).toBe(420);
    expect(householdsOf([m('x', '1')], store)).toBeUndefined();
  });
  test('검색 목록에도 세대수를 넣고, 못 찾은 단지는 비워 둔다. 공급 자료는 단지 파일에 넣는다', async () => {
    const { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { buildAppData } = await import('./build');
    const root = mkdtempSync(join(tmpdir(), 'hh-'));
    try {
      const data = join(root, 'data');
      const out = join(root, 'out');
      mkdirSync(join(data, 'regions'), { recursive: true });
      const region: RegionStore = {
        code: '11230',
        complexes: {
          '11230-1': { name: '답십리래미안', umdNm: '답십리동', jibun: '1', year: 2014 },
          '11230-2': { name: '청솔', umdNm: '답십리동', jibun: '2', year: 1990 },
        },
        months: { S: { '202401': { '11230-1': { '84.98': [100000, 1] }, '11230-2': { '59.9': [50000, 1] } } }, J: {} },
        fetched: { S: {}, J: {} },
      };
      writeFileSync(join(data, 'regions', '11230.json'), JSON.stringify(region));
      writeFileSync(join(data, 'households.json'), JSON.stringify({ '11230-1': { v: 1006, at: '2026-12-13' }, '11230-2': { v: null, at: '2026-12-13' } }));
      const moveIns = { 2027: 0, 2028: 351, 2029: 0 };
      writeFileSync(join(data, 'aptgin.json'), JSON.stringify({ 11230: { at: '2026-12-20', populationYm: '202611', population: 353191, moveIns } }));
      buildAppData(data, out);
      const index = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
      const byKey = Object.fromEntries(index.complexes.map((c: { key: string }) => [c.key, c]));
      expect(byKey['11230-1'].households).toBe(1006);
      expect(byKey['11230-2']).not.toHaveProperty('households');
      // 공급 자료는 단지 파일에만(검색 목록은 가볍게 둔다)
      expect(byKey['11230-1']).not.toHaveProperty('supplyStats');
      const apt = JSON.parse(readFileSync(join(out, 'apt', '11230-1.json'), 'utf8'));
      expect(apt.supplyStats).toEqual({ code: '11230', population: 353191, populationYm: '202611', moveIns, at: '2026-12-20' });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('교통 시간', async () => {
  const { fastestMinutes, firstMinutes, compareRoutes } = await import('./transit');
  test('경로 중 가장 짧은 시간(초)을 분으로', () => {
    expect(fastestMinutes({ status: 'OK', routes: [{ properties: { totalTime: 2950 } }, { properties: { totalTime: 2700 } }] })).toBe(45);
    expect(fastestMinutes({ status: 'NO_RESULTS' })).toBeNull();
  });
  test('첫 경로(앱의 추천순 맨 위와 같은지 보려고)와 최단 경로의 차이', () => {
    expect(firstMinutes({ status: 'OK', routes: [{ properties: { totalTime: 2950 } }, { properties: { totalTime: 2700 } }] })).toBe(49);
    expect(firstMinutes({ status: 'NO_RESULTS' })).toBeNull();
    const r = compareRoutes({
      a: { at: '2026-12-19', gangnam: [49, 45], yeouido: [40, 40] },
      b: { at: '2026-12-19', cityHall: [62, 55] },
      c: { at: '2026-12-19' },
    });
    expect(r).toEqual({ pairs: 3, slower: 2, slowerMedian: 5.5, meanGap: 11 / 3 });
    expect(compareRoutes({})).toEqual({ pairs: 0, slower: 0, slowerMedian: null, meanGap: null });
  });
});

describe('역 기준 교통 추정', () => {
  test('걷는 시간과 역에 들어가는 시간을 더하고, 못 잰 곳은 비운다', async () => {
    const { estimateFromStation, walkMinutes, STATION_ENTRY_MIN } = await import('./transit');
    expect(walkMinutes(500)).toBe(10); // 500m × 1.3 ÷ 67m/분
    expect(estimateFromStation({ gangnam: 30, yeouido: null, cityHall: 40 }, 500)).toEqual({
      gangnam: 40 + STATION_ENTRY_MIN,
      yeouido: null,
      cityHall: 50 + STATION_ENTRY_MIN,
    });
  });

  test('추정 검증: 직접 잰 단지의 추정을 다시 셈해 차이를 본다(목적지 옆·추정 단지는 뺀다)', async () => {
    const { checkEstimates, STATION_ENTRY_MIN: E } = await import('./transit');
    const targets = {
      gangnam: { x: '127.028001', y: '37.498086' },
      yeouido: { x: '126.924398', y: '37.521775' },
      cityHall: { x: '126.975598', y: '37.563682' },
    };
    const home = { x: '127.06', y: '37.65' }; // 노원 쪽, 세 목적지 모두 멀다
    const station = { id: 's', name: '역', x: '127.061', y: '37.651', walkM: 500 }; // 걷기 10분
    const near = {
      a: { home, station, at: '2026-12-18' },
      b: { home, station, at: '2026-12-18' },
      c: { home, station, at: '2026-12-18' },
      // 시청역 바로 옆 단지: 시청은 걷는 시간이라 빼고, 강남·여의도만 센다
      d: { home: targets.cityHall, station: { ...station, x: targets.cityHall.x, y: targets.cityHall.y }, at: '2026-12-18' },
    };
    const stations = { s: { name: '역', gangnam: 40, yeouido: 50, cityHall: null, at: '2026-12-18', route: 'first' as const } };
    const t = (gangnam: number | null, yeouido: number | null, cityHall: number | null, est?: boolean) =>
      ({ gangnam, yeouido, cityHall, at: '2026-12-18', est, route: est ? undefined : ('first' as const) });
    // 추정은 강남 40+10+E, 여의도 50+10+E
    const transit = {
      a: t(50 + E + 4, 60 + E + 2, 70), // +4, +2 (시청은 역 시간이 없어 뺀다)
      b: t(50 + E - 1, null, null), // −1
      c: t(1, 1, 1, true), // 추정값이라 뺀다
      d: t(50 + E + 6, 60 + E + 6, 3), // +6, +6, 시청 3분은 뺀다
    };
    const r = checkEstimates(transit, near, stations, targets);
    expect(r).toMatchObject({ complexes: 3, pairs: 5, diff: 4 }); // [−1, 2, 4, 6, 6]
    expect(r.meanAbs).toBeCloseTo(19 / 5);
    expect(r.within5).toBeCloseTo(3 / 5);
    expect(checkEstimates({}, near, stations, targets)).toMatchObject({ pairs: 0, diff: null });
    // 예전 방식(가장 빠른 경로)으로 잰 단지나 역과는 견주지 않는다
    expect(checkEstimates({ a: { ...transit.a, route: undefined } }, near, stations, targets)).toMatchObject({ pairs: 0 });
    expect(checkEstimates(transit, near, { s: { ...stations.s, route: undefined } }, targets)).toMatchObject({ pairs: 0 });
  });
});

describe('목적지 역 바로 옆', () => {
  test('1km 안이면 길찾기 대신 걷는 시간, 멀면 null', async () => {
    const { distanceM, nearTargetMinutes } = await import('./transit');
    const gangnam2 = { x: '127.02800140627488', y: '37.49808633653005' }; // 강남역 2호선
    const shinbundang = { x: '127.028185245594', y: '37.4967771303817' }; // 강남역 신분당선
    const yeoksam = { x: '127.036377', y: '37.500622' }; // 역삼역, 약 800m
    expect(Math.round(distanceM(gangnam2, shinbundang))).toBe(146);
    expect(nearTargetMinutes(gangnam2, gangnam2)).toBe(0);
    expect(nearTargetMinutes(shinbundang, gangnam2)).toBe(3);
    expect(nearTargetMinutes(yeoksam, gangnam2)).toBeGreaterThan(10);
    expect(nearTargetMinutes({ x: '126.924398', y: '37.521775' }, gangnam2)).toBeNull(); // 여의도역
  });
});

describe('단지에서 직접 잴 순서', () => {
  test('예전 방식으로 잰 단지, 값이 없는 단지, 추정만 있는 단지 순. 지금 방식으로 잰 단지는 빼고 거래 많은 순을 지킨다', async () => {
    const { directOrder } = await import('./transit');
    const jobs = ['old-busy', 'est-busy', 'none-busy', 'measured', 'est-quiet', 'failed-old', 'failed-new', 'none-quiet'].map((seq) => ({ seq }));
    const t = (v: number | null, at: string, est?: boolean, route?: 'first') => ({ gangnam: v, yeouido: v, cityHall: v, at, est, route });
    const transit = {
      'old-busy': t(59, '2026-12-14'), // 예전 방식(가장 빠른 경로)으로 잰 값: 다시 잰다
      'est-busy': t(40, '2026-12-16', true),
      measured: t(35, '2026-12-01', false, 'first'),
      'est-quiet': t(50, '2026-12-16', true),
      'failed-old': t(null, '2026-11-01', false, 'first'),
      'failed-new': t(null, '2026-12-10', false, 'first'),
    };
    expect(directOrder(jobs, transit, '2026-12-17').map((j) => j.seq)).toEqual([
      'old-busy', 'none-busy', 'failed-old', 'none-quiet', 'est-busy', 'est-quiet',
    ]);
    // 검증 표본: 추정만 있는 단지 앞쪽 하나를 맨 앞에(예전 방식 단지는 추정이 아니라 표본이 아니다)
    expect(directOrder(jobs, transit, '2026-12-17', 1).map((j) => j.seq)).toEqual([
      'est-busy', 'old-busy', 'none-busy', 'failed-old', 'none-quiet', 'est-quiet',
    ]);
  });
});

describe('K-apt 단지 짝짓기', () => {
  test('이름이 조금 달라도 같은 단지, 번호가 다르면 다른 단지', async () => {
    const { matchKapt, normName } = await import('./kapt');
    const list = [
      { kaptCode: 'A1', kaptName: '상계주공1단지' },
      { kaptCode: 'A10', kaptName: '상계주공10단지' },
      { kaptCode: 'B', kaptName: '답십리대우' },
      { kaptCode: 'BR', kaptName: '답십리대우아파트(임대)' },
    ];
    expect(normName('상계주공1(고층)')).toBe('상계주공1');
    expect(matchKapt('상계주공1', list)?.kaptCode).toBe('A1');
    expect(matchKapt('상계주공10', list)?.kaptCode).toBe('A10');
    expect(matchKapt('답십리대우', list)?.kaptCode).toBe('B');
    expect(matchKapt('상계주공2', list)).toBeNull();
  });
});

describe('공급 (부동산지인)', async () => {
  const { parseMoveIns, parsePopulation, populationMonth, supplyParams, populationParams } = await import('./aptgin');
  // 2026-12-20에 받은 군포시 응답을 줄인 것
  const supply = [
    [
      { villa_ent_cnt: 2, yyyy: 2025, ot_ent_cnt: 0, lawd_ent_cnt: 243, demand_cnt: 1359, apt_ent_cnt: 243, rent_ent_cnt: 0 },
      { villa_ent_cnt: 0, yyyy: 2026, ot_ent_cnt: 152, lawd_ent_cnt: 0, demand_cnt: 1357, apt_ent_cnt: 0, rent_ent_cnt: 0 },
      { villa_ent_cnt: 0, yyyy: 2027, ot_ent_cnt: 0, lawd_ent_cnt: 640, demand_cnt: 1357, apt_ent_cnt: 640, rent_ent_cnt: 0 },
      { villa_ent_cnt: 0, yyyy: 2028, ot_ent_cnt: 0, lawd_ent_cnt: 1574, demand_cnt: 1358, apt_ent_cnt: 1574, rent_ent_cnt: 0 },
      { villa_ent_cnt: 0, yyyy: 2029, ot_ent_cnt: 0, lawd_ent_cnt: 1889, demand_cnt: 1357, apt_ent_cnt: 1511, rent_ent_cnt: 378 },
      { villa_ent_cnt: 0, yyyy: 2030, ot_ent_cnt: 0, lawd_ent_cnt: 0, demand_cnt: 0, apt_ent_cnt: 0, rent_ent_cnt: 0 },
    ],
    [{ SI: '경기 군포시 당동', y1: 0 }],
  ];
  const population = {
    bList: [
      { POPUL_YYYY: '2025', POPUL: 251367, HOUSE_NUM: 111657 },
      { POPUL_YYYY: '2026', POPUL: 248585, HOUSE_NUM: 111835 },
      { POPUL_YYYY: '2024', POPUL: 255931, HOUSE_NUM: 112293 },
    ],
    eList: [],
  };

  test('입주물량은 분양과 임대를 합한 값(lawd_ent_cnt)을 해마다 남긴다', () => {
    expect(parseMoveIns(supply, 2026)).toEqual({ 2026: 0, 2027: 640, 2028: 1574, 2029: 1889, 2030: 0 });
  });
  test('인구수는 연도별 인구 중 최신 해', () => {
    expect(parsePopulation(population)).toEqual({ year: 2026, value: 248585 });
  });
  test('인구 자료 기준 달은 getAllUpdateDt의 02번(행정안전부)', () => {
    const body = [
      { code: '01', output: '국토교통부', gen_dt: '2026-12-01' },
      { code: '02', output: '행정안전부', gen_dt: '2026-11-01', code_name: '인구/세대수 정보' },
    ];
    expect(populationMonth(body)).toBe('202611');
    expect(populationMonth([{ code: '01', gen_dt: '2026-12-01' }])).toBeNull();
  });
  test('화면이 바뀌어 모양이 다르면 null(예전 값을 그대로 두게)', () => {
    expect(parseMoveIns({ error: 'x' }, 2026)).toBeNull();
    expect(parseMoveIns([[{ yyyy: 2027, total: 5 }]], 2026)).toBeNull();
    expect(parseMoveIns([[]], 2026)).toBeNull();
    expect(parsePopulation({ list: [] })).toBeNull();
    expect(parsePopulation({ bList: [{ POPUL_YYYY: '2026', POPUL: 0 }] })).toBeNull();
  });
  test('요청 값은 화면이 보내는 것과 같다(군포시, 2026-12-20, 인구 2026.11)', () => {
    expect(supplyParams('41410', '202611', '2026-12-20')).toEqual({
      loc: '4141000000', lv: '2', aptType: '1', year: '2026', genDt02YM: '202611', frDate: '202612', toDate: '202712',
      baseDt: '2026', baseBf01Dt: '2025', baseAf01Dt: '2027', baseAf02Dt: '2028', baseAf03Dt: '2029', baseAf04Dt: '2030', dosigu_yn: 'N',
    });
    expect(populationParams('41410', '202611')).toEqual({
      lv: '2', genDt02YM: '202611', genDt02YMS: '202601', genDt02M: '11', genDt02Bf00Y: '2026', genDt02Bf01Y: '2025',
      genDt02Bf02Y: '2024', genDt02Bf02YM: '202411', dosigu_yn: 'N', loc: '4141000000',
    });
    expect(populationParams('41410', '202701').genDt02Bf02YM).toBe('202501');
  });
});
