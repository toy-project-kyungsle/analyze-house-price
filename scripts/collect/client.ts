// 공공데이터포털 호출. API마다 하루 호출 한도가 따로 있어서 예산도 API별로 센다.
// 쓴 양은 날짜(한국 시간)별로 state.json에 남겨, 같은 날 여러 번 돌려도 한도를 넘지 않는다.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export const APIS = {
  trade: 'RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev',
  rent: 'RTMSDataSvcAptRent/getRTMSDataSvcAptRent',
  bld: 'BldRgstHubService/getBrExposPubuseAreaInfo',
  kaptList: 'AptListService4/getLegaldongAptList4',
  kaptInfo: 'AptBasisInfoServiceV6/getAphusBassInfoV6',
} as const;
export type ApiName = keyof typeof APIS;

const HOST = 'https://apis.data.go.kr/1613000/';
const RETRIES = 4;
const THROTTLE_RETRIES = 10;
const TIMEOUT_MS = 30_000;

// 초당 요청 제한이 API마다 다르다. 요청 간격을 이 값에서 시작해
// 제한에 걸리면 두 배로 늘리고, 잘 되면 조금씩 줄인다.
const BASE_INTERVAL_MS: Record<ApiName, number> = { trade: 120, rent: 120, bld: 300, kaptList: 200, kaptInfo: 200 };
const MAX_INTERVAL_MS = 5_000;

/** 오늘 한도를 다 쓴 API. 이 API만 멈추고 나머지는 계속 돈다. */
export class QuotaExceeded extends Error {
  constructor(readonly api: ApiName) {
    super(`${api}: 오늘 호출 한도를 다 썼어요`);
  }
}

/** 키가 없거나 활용신청이 안 된 API. 다시 해도 안 되니 바로 멈춘다. */
export class KeyRejected extends Error {
  constructor(readonly api: ApiName, detail: string) {
    super(`${api}: 인증키가 거부됐어요 (${detail}). 활용신청 상태를 확인해 주세요`);
  }
}

export function kstDate(d = new Date()): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

interface UsageFile {
  day: string;
  used: Record<ApiName, number>;
}

export class Budget {
  private usage: UsageFile;

  constructor(
    private file: string,
    private limits: Record<ApiName, number>,
  ) {
    const today = kstDate();
    const saved: UsageFile | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    const zero = { trade: 0, rent: 0, bld: 0, kaptList: 0, kaptInfo: 0 };
    // 예전 파일에는 새 API 칸이 없어서 0으로 채운다
    this.usage = saved?.day === today ? { day: today, used: { ...zero, ...saved.used } } : { day: today, used: zero };
  }

  left(api: ApiName) {
    return Math.max(0, this.limits[api] - this.usage.used[api]);
  }

  take(api: ApiName) {
    if (this.left(api) <= 0) throw new QuotaExceeded(api);
    this.usage.used[api]++;
  }

  /** 서버가 한도 초과라고 하면 남은 예산을 0으로 만든다 */
  exhaust(api: ApiName) {
    this.usage.used[api] = Math.max(this.usage.used[api], this.limits[api]);
  }

  used(api: ApiName) {
    return this.usage.used[api];
  }

  save() {
    writeFileSync(this.file, JSON.stringify(this.usage));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Verdict = 'ok' | 'quota' | 'throttle' | 'key' | 'retry';

// 정상: 실거래가 resultCode 000, 건축물대장 00. 오류는 returnReasonCode로 온다(XML 또는 JSON).
// 22 하루 한도 초과 · 23 초당 요청 제한 · 20 접근 거부 · 30 미등록 키 · 31 기한 만료 · 32 미등록 IP
export function judge(status: number, body: string): Verdict {
  const reason = body.match(/returnReasonCode"?\s*[>:]\s*"?(\d+)/)?.[1];
  if (reason === '23' || body.includes('PER_SECOND')) return 'throttle';
  if (reason === '22' || body.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS')) return 'quota';
  if (status === 429) return 'throttle';
  if (reason && ['20', '30', '31', '32'].includes(reason)) return 'key';
  if (status === 401 || status === 403) return 'key';
  if (status !== 200 || !body.trim()) return 'retry';
  const code = body.match(/<resultCode>(\w+)</)?.[1] ?? body.match(/"resultCode"\s*:\s*"(\w+)"/)?.[1];
  return code === '000' || code === '00' || code === '03' ? 'ok' : 'retry';
}

export class Client {
  private gate = Object.fromEntries(
    Object.entries(BASE_INTERVAL_MS).map(([api, ms]) => [api, { next: 0, interval: ms }]),
  ) as Record<ApiName, { next: number; interval: number }>;

  constructor(
    private key: string,
    readonly budget: Budget,
  ) {}

  /** API별로 요청 시작 간격을 지킨다. 동시에 여러 작업이 불러도 순서대로 간격을 둔다. */
  private async pace(api: ApiName) {
    const g = this.gate[api];
    const now = Date.now();
    const at = Math.max(now, g.next);
    g.next = at + g.interval;
    if (at > now) await sleep(at - now);
  }

  private slowDown(api: ApiName) {
    const g = this.gate[api];
    g.interval = Math.min(g.interval * 2, MAX_INTERVAL_MS);
    g.next = Date.now() + 1500 + g.interval; // 잠깐 쉬었다가 다시
  }

  private speedUp(api: ApiName) {
    const g = this.gate[api];
    g.interval = Math.max(BASE_INTERVAL_MS[api], g.interval * 0.97);
  }

  intervalOf(api: ApiName) {
    return Math.round(this.gate[api].interval);
  }

  /** @param path 같은 서비스의 다른 오퍼레이션(예 건축물대장 총괄표제부). 한도는 api 것을 함께 쓴다 */
  async get(api: ApiName, params: Record<string, string>, path: string = APIS[api]): Promise<string> {
    const url = `${HOST}${path}?${new URLSearchParams({ serviceKey: this.key, ...params })}`;
    let lastError = '';
    let throttled = 0;
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      if (attempt) await sleep(1000 * 3 ** (attempt - 1) + Math.random() * 500);
      await this.pace(api);
      this.budget.take(api); // 재시도도 호출 한 번으로 센다
      let status = 0;
      let body = '';
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        status = res.status;
        body = await res.text();
      } catch (e) {
        lastError = (e as Error).message;
        continue;
      }
      const v = judge(status, body);
      if (v === 'ok') {
        this.speedUp(api);
        return body;
      }
      if (v === 'throttle') {
        // 초당 제한은 실패로 치지 않고 속도만 늦춘다
        this.slowDown(api);
        if (++throttled < THROTTLE_RETRIES) attempt--;
        lastError = '초당 요청 제한';
        continue;
      }
      if (v === 'quota') {
        this.budget.exhaust(api);
        throw new QuotaExceeded(api);
      }
      if (v === 'key') throw new KeyRejected(api, body.match(/<returnAuthMsg>(.*?)</)?.[1] ?? `HTTP ${status}`);
      lastError = `HTTP ${status} ${body.slice(0, 120).replace(/\s+/g, ' ')}`;
    }
    throw new Error(`${api} 요청이 ${RETRIES}번 실패했어요: ${lastError}`);
  }
}

/** 동시에 n개씩 돌린다. stop()이 true면 새 작업을 꺼내지 않는다. */
export async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>, stop: () => boolean = () => false) {
  let next = 0;
  async function worker() {
    while (next < items.length && !stop()) await fn(items[next++]);
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}
