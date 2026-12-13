import { describe, expect, test } from 'vitest';
import { tryUse, waitLabel } from './ratelimit';

const MIN = 60_000;
const rules = [{ window: MIN, max: 3 }, { window: 60 * MIN, max: 5 }];

describe('사용 제한', () => {
  test('분당 3번까지, 넘으면 가장 오래된 기록이 1분 지날 때까지 막는다', () => {
    let h: number[] = [];
    for (const t of [0, 1000, 2000]) {
      const v = tryUse(h, t, rules);
      expect(v.ok).toBe(true);
      h = v.history;
    }
    const blocked = tryUse(h, 3000, rules);
    expect(blocked).toMatchObject({ ok: false, retryAfterMs: MIN - 3000 });
    expect(tryUse(h, MIN + 1, rules).ok).toBe(true);
  });

  test('분당은 괜찮아도 시간당 5번을 넘으면 막는다', () => {
    const h = [0, 2 * MIN, 4 * MIN, 6 * MIN, 8 * MIN];
    const v = tryUse(h, 10 * MIN, rules);
    expect(v).toMatchObject({ ok: false, retryAfterMs: 50 * MIN });
  });

  test('막힌 시도는 기록에 남지 않고, 오래된 기록과 이상한 값은 버린다', () => {
    const v = tryUse([Number.NaN, -999 * MIN, 0, 1, 2], 3, rules);
    expect(v.ok).toBe(false);
    expect(v.history).toEqual([0, 1, 2]);
  });

  test('기다릴 시간 글', () => {
    expect(waitLabel(4200)).toBe('5초');
    expect(waitLabel(61_000)).toBe('2분');
    expect(waitLabel(90 * MIN)).toBe('2시간');
  });
});
