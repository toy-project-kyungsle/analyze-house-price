import { describe, expect, test } from 'vitest';
import { loadWorkers, lookupWorkers } from './workers';

describe('교재 직장 데이터', () => {
  const bySido = { 경기: { 수원시: 481383, '수원시 장안구': 81345 }, 서울: { 동대문구: 145777 } };

  test('시 아래 구, 없으면 시 값', () => {
    expect(lookupWorkers(bySido, '경기', '수원시 장안구')).toBe(81345);
    expect(lookupWorkers(bySido, '경기', '수원시 매탄구')).toBe(481383);
    expect(lookupWorkers(bySido, '인천', '제물포구')).toBeUndefined();
  });

  test('저장소의 파일에 서울 25개 구가 다 있다', () => {
    const w = loadWorkers();
    expect(Object.keys(w?.bySido['서울'] ?? {})).toHaveLength(25);
    expect(w?.bySido['서울']?.['동대문구']).toBe(145777);
  });
});
