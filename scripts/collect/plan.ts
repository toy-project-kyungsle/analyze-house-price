// 받을 달을 우선순위대로 고른다.
//   1. 최근 3개월: 신고 기한(30일)과 해제 신고 때문에 계속 바뀐다. 하루에 한 번
//   2. 거르기 규칙이 바뀐 달: 예전 규칙으로 받은 달을 새 규칙으로
//   3. 3~12개월 전 달 중 30일 넘게 안 본 달: 늦은 해제 반영
//   4. 아직 안 받은 달: 시군구 하나씩, 그 안에서는 최근 달부터

import { diffMonths, monthRange } from '../../src/lib/month';
import type { Kind, RegionStore } from './store';
import { RULE } from './transactions';

export interface Task {
  kind: Kind;
  region: string;
  ym: string;
  why: 'recent' | 'rule' | 'recheck' | 'backfill';
}

const daysSince = (iso: string, now: number) => (now - Date.parse(iso)) / 86_400_000;

export function plan(stores: RegionStore[], kind: Kind, from: string, nowYm: string, now = Date.now()): Task[] {
  const buckets: Record<Task['why'], Task[]> = { recent: [], rule: [], recheck: [], backfill: [] };
  for (const s of stores) {
    for (const ym of monthRange(from, nowYm).reverse()) {
      const at = s.fetched[kind][ym];
      const age = diffMonths(nowYm, ym);
      const why: Task['why'] | null = !at
        ? 'backfill'
        : age < 3 && daysSince(at, now) > 0.8
          ? 'recent'
          : (s.rule?.[kind]?.[ym] ?? 1) < RULE
            ? 'rule'
            : age < 12 && daysSince(at, now) > 30
              ? 'recheck'
              : null;
      if (why) buckets[why].push({ kind, region: s.code, ym, why });
    }
  }
  return [...buckets.recent, ...buckets.rule, ...buckets.recheck, ...buckets.backfill];
}
