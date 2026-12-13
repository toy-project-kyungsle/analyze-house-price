import { describe, expect, test } from 'vitest';
import {
  analyze, busiestType, findCurrent, findPeak, findTrough, homeReturn, investReturn, nearestWithin, round100,
} from './market';
import type { Series } from './types';

// 월평균이 avg가 되도록 [합계, 건수]를 만든다
const m = (avg: number, cnt = 2): [number, number] => [avg * cnt, cnt];

describe('전고점', () => {
  test('2021~2022 중 월평균 최고, 범위 밖 값은 무시', () => {
    const S = { '202012': m(99999), '202106': m(80000), '202111': m(95000), '202204': m(90000), '202301': m(99999) };
    expect(findPeak(S)).toBe('202111');
  });
  test('같은 값이면 앞쪽 달', () => {
    expect(findPeak({ '202105': m(90000), '202109': m(90000) })).toBe('202105');
  });
});

describe('전저점', () => {
  test('3개월 가중평균으로 바닥 구간을 찾고 ±1개월 안에서 실제 최저 달로 맞춘다', () => {
    const S = {
      '202111': m(100000),
      '202301': m(70000, 1),
      '202302': m(72000, 10), // 1~3월 창의 가중평균이 가장 낮다
      '202303': m(71000, 10),
      '202306': m(90000, 10),
      '202307': m(65000, 1), // 한 건짜리 이상치: 창 평균은 높아서 바닥 구간이 아니다
      '202308': m(90000, 10),
    };
    expect(findTrough(S, '202111')).toBe('202301');
  });
  test('전고점 다음 달부터, 빨라도 2022.01부터 찾는다', () => {
    const S = { '202112': m(50000), '202201': m(60000), '202206': m(80000), '202207': m(65000) };
    expect(findTrough(S, '202106')).toBe('202201');
    expect(findTrough(S, '202206')).toBe('202207');
  });
  test('범위 밖 달은 창에도 보정에도 안 들어간다', () => {
    expect(findTrough({ '202111': m(100000), '202412': m(80000), '202501': m(10000) }, '202111')).toBe('202412');
  });
});

describe('현재 · 가까운 달', () => {
  test('매매가 있었던 가장 최근 달', () => {
    expect(findCurrent({ '202401': m(1), '202610': m(1), '202611': [0, 0] })).toBe('202610');
    expect(findCurrent({})).toBeNull();
  });
  test('거리가 같으면 앞쪽 달', () => {
    const J = { '202103': m(30000), '202107': m(32000) };
    expect(nearestWithin(J, '202105', 6)?.ym).toBe('202103');
    expect(nearestWithin(J, '202106', 6)?.ym).toBe('202107');
    expect(nearestWithin(J, '202201', 3)).toBeNull();
  });
});

describe('analyze', () => {
  test('직접 고른 달에 매매가 없으면 ±3개월 안의 가까운 달 매매가를 쓴다', () => {
    const type = {
      S: { '202108': m(90000), '202110': m(95000, 1), '202301': m(70000), '202610': m(85000) } as Series,
      J: { '202110': m(50000) } as Series,
    };
    const r = analyze(type, { picks: { peak: '202111' }, nowYm: '202612' });
    expect(r.peak?.ym).toBe('202111');
    expect(r.peak?.sale.ym).toBe('202110');
    expect(r.peak?.jeonse?.avg).toBe(50000);
    expect(r.warnings.map((w) => w.code)).toEqual(['thin-peak']);
  });
  test('최근 6개월 넘게 매매가 없으면 경고', () => {
    const r = analyze({ S: { '202110': m(95000), '202302': m(70000), '202605': m(85000) }, J: {} }, { nowYm: '202612' });
    expect(r.warnings[0]).toEqual({ code: 'stale', months: 7, ym: '202605' });
  });
});

describe('수익률', () => {
  test('갭투자: (현재 − 매수) ÷ (매수 − 전세)', () => {
    expect(investReturn({ buy: 100000, jeonse: 60000, current: 120000 })).toEqual({
      invest: 40000, profit: 20000, rate: 0.5, jeonseRatio: 0.6,
    });
  });
  test('갭투자: 전세가 ≥ 매매가면 무한대', () => {
    expect(investReturn({ buy: 50000, jeonse: 52000, current: 60000 }).rate).toBe(Infinity);
  });
  test('내집마련: 대출 = min(KB × LTV, 한도)', () => {
    const small = homeReturn({ buy: 50000, kb: 50000, current: 60000, ltv: 0.7, limit: 60000 });
    expect(small.loan).toBe(35000);
    expect(small.rate).toBeCloseTo(10000 / 15000);
    const big = homeReturn({ buy: 150000, kb: 150000, current: 120000, ltv: 0.7, limit: 60000 });
    expect(big.loan).toBe(60000);
    expect(big.rate).toBeCloseTo(-30000 / 90000);
  });
});

test('100만원 단위 반올림', () => {
  expect(round100(84549)).toBe(84500);
  expect(round100(84550)).toBe(84600);
});

test('매매 건수가 가장 많은 평형', () => {
  const a = { area: 59, S: { '202101': m(1, 3) } };
  const b = { area: 84, S: { '202101': m(1, 2), '202102': m(1, 2) } };
  expect(busiestType([a, b])?.area).toBe(84);
});

describe('이상치', () => {
  // 5.7억 근처에서 거래되다가 3억 단건이 끼어든 경우(상계주공2 58㎡ 2024.04와 같은 모양)
  const S: Series = {
    '202110': m(70000), '202111': m(71000),
    '202312': m(57000), '202401': m(56000), '202402': m(57500), '202403': m(56500),
    '202404': m(30000, 1),
    '202405': m(57000), '202406': m(58000), '202610': m(62000),
  };
  test('1건짜리 달이 앞뒤 3개월 중앙값의 75% 미만이면 이상치', async () => {
    const { isOutlier } = await import('./market');
    expect(isOutlier(S, '202404')).toBe(true);
    expect(isOutlier(S, '202401')).toBe(false); // 2건짜리는 건드리지 않는다
  });
  test('자동으로 찾는 전저점에서 이상치 달을 뺀다', () => {
    expect(analyze({ S, J: {} }).trough?.sale.ym).toBe('202401');
  });
  test('직접 고른 달은 이상치여도 그대로 쓴다', () => {
    expect(analyze({ S, J: {} }, { picks: { trough: '202404' } }).trough?.sale.avg).toBe(30000);
  });
  test('전세도 이상치 달은 건너뛰고 가까운 달을 쓴다', () => {
    const J: Series = { '202110': m(40000), '202109': m(39000), '202108': m(39500), '202111': m(1800, 1), '202112': m(40500) };
    expect(analyze({ S, J }, { picks: { peak: '202111' } }).peak?.jeonse?.avg).toBe(40000);
  });
});
