import { expect, test } from 'vitest';
import { areaInfo } from './area';
import { eok, parseAmount, pct } from './format';
import { buildSearchIndex, choseong, search } from './search';

test('억 단위 표시', () => {
  expect(eok(84500)).toBe('8억 4,500만');
  expect(eok(80000)).toBe('8억');
  expect(eok(4500)).toBe('4,500만');
  expect(eok(-12300)).toBe('-1억 2,300만');
});

test('금액 입력 읽기', () => {
  expect(parseAmount('84,500')).toBe(84500);
  expect(parseAmount('8억 4500')).toBe(84500);
  expect(parseAmount('8억4,500만원')).toBe(84500);
  expect(parseAmount('8.45억')).toBe(84500);
  expect(parseAmount('abc')).toBeNull();
});

test('수익률 표시', () => {
  expect(pct(0.5)).toBe('+50.0%');
  expect(pct(-0.123)).toBe('-12.3%');
  expect(pct(Infinity)).toBe('무한대');
});

test('평형: 공급면적이 있으면 정확히, 같은 단지 비율이 있으면 그걸로, 없으면 범위로', () => {
  expect(areaInfo(84.97, 112.4)).toEqual({ exact: true, label: '34평' });
  expect(areaInfo(84.97, null, 1.3)).toEqual({ exact: false, label: '약 33평' });
  expect(areaInfo(84.97, null)).toEqual({ exact: false, label: '31~33평' });
  // 원래 식은 19㎡를 11~13평으로 부풀렸다
  expect(areaInfo(19.15, null)).toEqual({ exact: false, label: '8~9평' });
});

test('검색: 띄어쓰기 단위 AND, 초성, 지역명, 2자 미만 무시', () => {
  const base = { sido: '서울', year: 2000, areas: [] };
  const idx = buildSearchIndex([
    { ...base, key: 'a', name: '새빛센트럴', sigungu: '동대문구', dong: '답십리동' },
    { ...base, key: 'b', name: '강변숲', sigungu: '성동구', dong: '옥수동' },
  ]);
  const names = (q: string) => search(idx, q).items.map((c) => c.name);
  expect(choseong('새빛')).toBe('ㅅㅂ');
  expect(names('답십리 새빛')).toEqual(['새빛센트럴']);
  expect(names('ㄱㅂ')).toEqual(['강변숲']);
  expect(names('성동')).toEqual(['강변숲']);
  expect(search(idx, '강').total).toBe(0);
});
