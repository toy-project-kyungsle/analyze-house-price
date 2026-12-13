// 정해진 시간 안에 몇 번까지 허용하는 제한(슬라이딩 윈도). 여러 규칙을 함께 건다(분당·시간당·하루).
// 기록은 호출한 쪽이 저장하고, 여기서는 '지금 해도 되나, 안 되면 언제부터'만 계산한다.

export interface RateRule {
  /** ms */
  window: number;
  max: number;
}

export type RateVerdict = { ok: true; history: number[] } | { ok: false; retryAfterMs: number; history: number[] };

/**
 * @param history 지난 사용 시각(ms). 가장 긴 창보다 오래된 건 버린다
 * @returns 허용하면 지금 시각을 더한 기록, 막으면 가장 빨리 풀리는 때까지 남은 시간
 */
export function tryUse(history: number[], now: number, rules: RateRule[]): RateVerdict {
  const longest = Math.max(...rules.map((r) => r.window));
  const recent = history.filter((t) => Number.isFinite(t) && t > now - longest && t <= now).sort((a, b) => a - b);
  let retryAfterMs = 0;
  for (const r of rules) {
    const inWindow = recent.filter((t) => t > now - r.window);
    if (inWindow.length >= r.max) {
      // 창 안의 기록 중 (넘친 만큼) 오래된 것이 창 밖으로 나가야 풀린다
      const oldest = inWindow[inWindow.length - r.max]!;
      retryAfterMs = Math.max(retryAfterMs, oldest + r.window - now);
    }
  }
  return retryAfterMs > 0 ? { ok: false, retryAfterMs, history: recent } : { ok: true, history: [...recent, now] };
}

/** 4200 → '5초', 61000 → '2분', 5_400_000 → '2시간' (올려서 센다) */
export function waitLabel(ms: number): string {
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}초`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m}분`;
  return `${Math.ceil(m / 60)}시간`;
}
