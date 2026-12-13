// 브라우저 한 곳에서 카카오맵을 너무 자주 부르지 않게 막는다.
// 카카오맵은 하루 무료 한도가 있고 키가 페이지에 드러나므로, 사람이 보통 쓰는 정도만 허용한다.
//   - 단지 하나 열 때(지도 + 주변 검색) 1번으로 센다
//   - 1분 6번 · 1시간 40번 · 하루 150번
// 저장소가 막힌 브라우저(사생활 보호 모드)도 같은 창 안에서는 메모리 기록으로 센다.
// 주의: 이건 이 사이트를 통한 사용만 막는다. 키 자체의 마지막 방어선은 카카오 콘솔(도메인 제한, 유료 API 꺼 두기)이다.

import { tryUse, type RateRule } from '#shared/ratelimit';
import { storage } from './storage';

const KEY = 'kakao:uses';
const MIN = 60_000;
export const KAKAO_RULES: RateRule[] = [
  { window: MIN, max: 6 },
  { window: 60 * MIN, max: 40 },
  { window: 24 * 60 * MIN, max: 150 },
];

let memory: number[] = [];

/** 지금 카카오를 불러도 되면 기록하고 null, 안 되면 기다릴 시간(ms) */
export function takeKakaoUse(now = Date.now()): number | null {
  const saved = storage.get(KEY);
  const stored = Array.isArray(saved) ? saved.filter((t): t is number => typeof t === 'number') : [];
  // 저장된 기록과 메모리 기록 중 많은 쪽을 믿는다(지운 저장소로 우회하는 것도 같은 창에선 막힌다)
  const history = stored.length >= memory.length ? stored : memory;
  const v = tryUse(history, now, KAKAO_RULES);
  memory = v.history;
  if (!v.ok) return v.retryAfterMs;
  storage.set(KEY, v.history);
  return null;
}
