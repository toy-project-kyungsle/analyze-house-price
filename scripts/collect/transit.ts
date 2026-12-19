// 단지에서 업무지구(강남·여의도·시청)까지 대중교통 시간을 카카오 길찾기로 잰다.
//
//   KAKAO_REST_KEY=... npm run transit -- --budget 900
//
// 카카오 대중교통 API는 브라우저에서 부를 수 없고(CORS 막힘) REST 키는 감춰야 해서, GitHub Actions에서만 돈다.
// 길찾기 무료 한도는 하루 1,000건뿐이라 단지 1.7만 곳을 하나씩 재면 두 달이 걸린다. 그래서
//   1. (장소 검색, 하루 10만 건) 단지 좌표와 가장 가까운 지하철역을 찾아 둔다
//   2. (길찾기) 역마다 업무지구까지 시간을 잰다. 역은 수백 곳이라 며칠이면 끝난다
//   3. 단지 시간 = 역 시간 + 역까지 걷는 시간(추정) + 역에 들어가는 시간. 역이 1.5km보다 멀면(버스 동네) 추정하지 않는다
//   4. 길찾기 예산이 남으면 단지에서 직접 잰다. 값이 아예 없는 단지(역이 먼 동네)부터, 그다음 거래 많은 단지부터.
//      다만 매일 CHECK_PER_DAY곳은 추정값이 있는 단지를 먼저 잰다. 직접 잰 값과 추정을 견줘 3단계 식을 검증하려고
// 출발 시각을 정할 수 없어 부르는 시각 기준이다. 그래서 낮(Actions 11시 KST)에 돌린다.
// 시간은 카카오 응답의 첫 경로로 잰다. 카카오맵 앱이 추천순 맨 위에 보여 주는 경로라 사람이 앱에서 보는 값과 맞는다.
// 예전에는 경로 15개 중 가장 빠른 것을 골랐는데, 환승을 서너 번 하는 조합이 뽑혀 앱보다 5~16분 빨랐다
// (행신동 소만마을 → 강남 첫 경로 72분, 가장 빠른 경로 62분). 예전 방식으로 잰 역·단지는 route가 없어 다시 잰다.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kstDate } from './client';
import { parseArgs, ROOT } from './cli';
import { regionOf } from './regions';
import { DataDir, tradesBySeq, type ComplexMeta, type TransitEntry } from './store';

const HOST = 'https://dapi.kakao.com';
const INTERVAL_MS = { route: 250, local: 70 }; // 길찾기 초당 4건, 장소 검색 초당 14건
/** 역까지 이 거리보다 멀면 역 기준으로 추정하지 않는다(m) */
const MAX_WALK_M = 1500;
/** 목적지 역에서 이만큼 안이면 길찾기 대신 걷는 시간으로 본다(m). 강남역에서 강남역처럼 경로가 안 나온다 */
const NEAR_TARGET_M = 1000;
/**
 * 역 기준 추정에 더하는 시간(분). 역 좌표에서 출발한 길찾기에는 역에 들어가 타는 곳까지 가는 시간이 거의 없다.
 * 아직 자료가 없어 정한 임시값이다. 매 실행 끝의 '추정 검증' 로그가 직접 잰 값과의 차이(중앙값)를 알려 주니,
 * 그 값이 0에서 멀면 그만큼 고친다
 */
export const STATION_ENTRY_MIN = 3;
/** 4단계에서 날마다 추정값이 있는 단지를 먼저 직접 잴 곳 수(검증 표본). 3곳씩 재니 길찾기 90건 */
const CHECK_PER_DAY = 30;
/** 지금 재는 방식. 이것과 다른 값(예전의 가장 빠른 경로)은 다시 잰다 */
export const ROUTE = 'first' as const;
/** 네트워크 오류·카카오 서버 오류(5xx)는 이만큼 시도한다 */
const RETRIES = 4;
const DESTINATIONS = { gangnam: '강남역 2호선', yeouido: '여의도역 5호선', cityHall: '시청역 1호선' } as const;
type Destination = keyof typeof DESTINATIONS;

interface Coord {
  x: string;
  y: string;
}

/** 오늘 쓴 카카오 호출 수. 한도를 넘지 않도록 파일에 남겨 같은 날 여러 번 돌려도 이어서 센다 */
class KakaoBudget {
  private used: number;
  constructor(
    private file: string,
    private limit: number,
  ) {
    const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    this.used = saved?.day === kstDate() ? saved.used : 0;
  }
  left() {
    return Math.max(0, this.limit - this.used);
  }
  take() {
    if (this.left() <= 0) throw new Error('오늘 카카오 예산을 다 썼어요');
    this.used++;
  }
  save() {
    writeFileSync(this.file, JSON.stringify({ day: kstDate(), used: this.used }));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type RouteBody = { status?: string; routes?: { properties?: { totalTime?: number } }[] };

/** 길찾기 응답에서 가장 빠른 경로(분). 경로가 없으면 null */
export function fastestMinutes(body: RouteBody): number | null {
  if (body.status !== 'OK' || !body.routes?.length) return null;
  const secs = body.routes.map((r) => r.properties?.totalTime).filter((t): t is number => typeof t === 'number' && t > 0);
  return secs.length ? Math.round(Math.min(...secs) / 60) : null;
}

/** 응답의 첫 경로(분). 카카오맵 앱은 추천순 맨 위 경로를 먼저 보여 주는데, 응답 순서가 그와 같은지 보려고 남긴다 */
export function firstMinutes(body: RouteBody): number | null {
  const t = body.status === 'OK' ? body.routes?.[0]?.properties?.totalTime : undefined;
  return typeof t === 'number' && t > 0 ? Math.round(t / 60) : null;
}

/** 단지 → 목적지마다 [첫 경로, 최단 경로](분). 직접 잴 때만 남긴다 */
type RouteLog = Record<string, { at: string } & Partial<Record<Destination, [number, number]>>>;

/**
 * 첫 경로와 최단 경로가 얼마나 다른가. 앱에서 보는 시간보다 우리가 빠르다는 말이 있어서,
 * 최단 대신 첫 경로를 쓰면 앱과 맞을지 판단하려고 매 실행 로그에 남긴다
 */
export function compareRoutes(log: RouteLog): { pairs: number; slower: number; slowerMedian: number | null; meanGap: number | null } {
  const gaps = Object.values(log).flatMap((e) =>
    Object.entries(e)
      .filter((kv): kv is [string, [number, number]] => Array.isArray(kv[1]))
      .map(([, [first, fastest]]) => first - fastest),
  );
  const slow = gaps.filter((g) => g > 0).sort((a, b) => a - b);
  const mid = slow.length >> 1;
  return {
    pairs: gaps.length,
    slower: slow.length,
    slowerMedian: slow.length ? (slow.length % 2 ? slow[mid]! : (slow[mid - 1]! + slow[mid]!) / 2) : null,
    meanGap: gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null,
  };
}

/** 직접 쟀는데 경로를 하나도 못 찾은 단지는 이만큼 지나야 다시 잰다(일) */
const RETRY_DAYS = 30;

const hasTime = (e?: TransitEntry) => !!e && (e.gangnam ?? e.yeouido ?? e.cityHall) !== null;

/**
 * 4단계에서 단지에서 직접 잴 순서. 지금 방식(ROUTE)으로 직접 잰 단지는 빼고
 *   1. 추정만 있는 단지 앞쪽 checks곳(추정 검증 표본)
 *   2. 예전 방식(가장 빠른 경로)으로 잰 단지: 틀린 값이 보이는 게 빈 칸보다 해로워서 먼저
 *   3. 값이 아예 없는 단지
 *   4. 역 기준 추정만 있는 단지
 * 같은 무리 안에서는 받은 순서(거래 많은 순)를 지킨다. 경로를 못 찾은 단지에 날마다 예산을 쓰지 않도록
 * 지금 방식으로 쟀는데 모두 null이었던 곳은 RETRY_DAYS가 지나야 다시 넣는다
 */
export function directOrder<T extends { seq: string }>(
  jobs: T[],
  transit: Record<string, TransitEntry>,
  today: string,
  checks = 0,
): T[] {
  const days = (day: string) => (Date.parse(today) - Date.parse(day)) / 86_400_000;
  const done = (e?: TransitEntry) => !!e && !e.est && e.route === ROUTE && (hasTime(e) || days(e.at) < RETRY_DAYS);
  const todo = jobs.filter((j) => !done(transit[j.seq]));
  const sample = new Set(todo.filter((j) => transit[j.seq]?.est).slice(0, checks));
  const rest = todo.filter((j) => !sample.has(j));
  const stale = (j: T) => hasTime(transit[j.seq]) && !transit[j.seq]!.est;
  return [
    ...sample,
    ...rest.filter(stale),
    ...rest.filter((j) => !hasTime(transit[j.seq])),
    ...rest.filter((j) => transit[j.seq]?.est),
  ];
}

/** 단지에서 역까지 걷는 시간(분). 직선거리의 1.3배를 분당 67m로 걷는다고 본다 */
export function walkMinutes(meters: number): number {
  return Math.ceil((meters * 1.3) / 67);
}

/** 두 좌표 사이 직선거리(m) */
export function distanceM(a: Coord, b: Coord): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const [lat1, lat2] = [rad(Number(a.y)), rad(Number(b.y))];
  const dLat = lat2 - lat1;
  const dLng = rad(Number(b.x) - Number(a.x));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** 목적지 역 바로 옆이면 걷는 시간(분), 아니면 null(길찾기로 잰다) */
export function nearTargetMinutes(from: Coord, target: Coord): number | null {
  const m = distanceM(from, target);
  return m <= NEAR_TARGET_M ? walkMinutes(m) : null;
}

/** 역 시간에 걷는 시간과 역에 들어가는 시간을 더한 단지 시간. 역 시간을 못 잰 곳은 null */
export function estimateFromStation(
  station: { gangnam: number | null; yeouido: number | null; cityHall: number | null },
  walkM: number,
): Pick<TransitEntry, Destination> {
  const w = walkMinutes(walkM) + STATION_ENTRY_MIN;
  const add = (m: number | null) => (m === null ? null : m + w);
  return { gangnam: add(station.gangnam), yeouido: add(station.yeouido), cityHall: add(station.cityHall) };
}

interface NearStation {
  /** 카카오 장소 id */
  id: string;
  name: string;
  x: string;
  y: string;
  /** 단지에서 직선거리(m) */
  walkM: number;
}
/** 단지 → 좌표와 가까운 역. 좌표를 못 찾았으면 home이 null, 2km 안에 역이 없으면 station이 null */
type NearStore = Record<string, { home: Coord | null; station: NearStation | null; at: string }>;
/** 역 id → 업무지구까지 시간 */
type StationStore = Record<string, { name: string } & Pick<TransitEntry, Destination | 'at' | 'route'>>;

/**
 * 추정 검증. 단지에서 직접 잰 곳마다 '역 기준으로 추정했다면 몇 분이었을지'를 다시 셈해 직접 잰 값과 견준다.
 * 목적지 역 1km 안(걷는 시간으로 채운 값)은 길찾기가 아니라서 뺀다.
 * diff는 (직접 − 추정)의 중앙값: +면 추정이 짧게(빠르게) 나온다는 뜻이고, 그만큼 STATION_ENTRY_MIN을 늘리면 된다
 */
export function checkEstimates(
  transit: Record<string, TransitEntry>,
  near: NearStore,
  stations: StationStore,
  targets: Record<Destination, Coord>,
): { complexes: number; pairs: number; diff: number | null; meanAbs: number | null; within5: number | null } {
  const diffs: number[] = [];
  const seqs = new Set<string>();
  for (const [seq, e] of Object.entries(transit)) {
    const v = near[seq];
    const st = v?.station;
    // 같은 방식(ROUTE)으로 잰 단지와 역끼리만 견준다
    if (e.est || e.route !== ROUTE || !v?.home || !st || st.walkM > MAX_WALK_M || stations[st.id]?.route !== ROUTE) continue;
    const est = estimateFromStation(stations[st.id]!, st.walkM);
    for (const k of Object.keys(targets) as Destination[]) {
      const [direct, guess] = [e[k], est[k]];
      if (direct === null || guess === null) continue;
      if (distanceM(v.home, targets[k]) <= NEAR_TARGET_M || distanceM(st, targets[k]) <= NEAR_TARGET_M) continue;
      diffs.push(direct - guess);
      seqs.add(seq);
    }
  }
  if (!diffs.length) return { complexes: 0, pairs: 0, diff: null, meanAbs: null, within5: null };
  const sorted = [...diffs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return {
    complexes: seqs.size,
    pairs: diffs.length,
    diff: sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2,
    meanAbs: diffs.reduce((s, d) => s + Math.abs(d), 0) / diffs.length,
    within5: diffs.filter((d) => Math.abs(d) <= 5).length / diffs.length,
  };
}

/** 키 문제나 한도 초과. 다시 불러도 소용없다 */
class KakaoRejected extends Error {}

class Kakao {
  private next = { route: 0, local: 0 };
  constructor(
    private key: string,
    private budget: { route: KakaoBudget; local: KakaoBudget },
  ) {}

  /**
   * 네트워크 오류·5xx는 잠깐 쉬고 다시 해 본다. 한 번 끊겼다고 그날 예산을 버리지 않고,
   * 서버 오류를 '경로 없음'(null)으로 저장해 다시 재지 않는 일도 없게 한다. 끝내 안 되면 던진다
   */
  private async get(budget: KakaoBudget, path: string, params: Record<string, string>) {
    const lane = budget === this.budget.route ? 'route' : 'local';
    for (let attempt = 1; ; attempt++) {
      budget.take();
      const wait = this.next[lane] - Date.now();
      this.next[lane] = Math.max(Date.now(), this.next[lane]) + INTERVAL_MS[lane];
      if (wait > 0) await sleep(wait);
      try {
        const res = await fetch(`${HOST}${path}?${new URLSearchParams(params)}`, {
          headers: { Authorization: `KakaoAK ${this.key}` },
          signal: AbortSignal.timeout(20_000),
        });
        // 한도 초과·키 문제는 더 불러도 소용없으니 바로 멈춘다
        if (res.status === 401 || res.status === 403 || res.status === 429) {
          throw new KakaoRejected(`카카오가 거절했어요 (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
        }
        if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
        if (!res.ok) return null;
        return await res.json();
      } catch (e) {
        if (e instanceof KakaoRejected || attempt >= RETRIES) throw e;
        console.warn(`  ! 카카오 ${path} 다시 시도 ${attempt}/${RETRIES - 1}: ${(e as Error).message}`);
        await sleep(1000 * 2 ** attempt);
      }
    }
  }

  async locate(query: string, keyword = false): Promise<Coord | null> {
    const path = keyword ? '/v2/local/search/keyword.json' : '/v2/local/search/address.json';
    const body = await this.get(this.budget.local, path, { query, size: '1' });
    const doc = body?.documents?.[0];
    return doc ? { x: doc.x, y: doc.y } : null;
  }

  /** 2km 안 가장 가까운 지하철역 */
  async nearestStation(home: Coord): Promise<NearStation | null> {
    const body = await this.get(this.budget.local, '/v2/local/search/category.json', {
      category_group_code: 'SW8', x: home.x, y: home.y, radius: '2000', sort: 'distance', size: '1',
    });
    const d = body?.documents?.[0];
    return d ? { id: d.id, name: d.place_name, x: d.x, y: d.y, walkM: Number(d.distance) } : null;
  }

  async minutes(from: Coord, to: Coord): Promise<{ fastest: number | null; first: number | null }> {
    const body = await this.get(this.budget.route, '/v2/routing/publictraffic', {
      start_x: from.x,
      start_y: from.y,
      end_x: to.x,
      end_y: to.y,
    });
    return body ? { fastest: fastestMinutes(body), first: firstMinutes(body) } : { fastest: null, first: null };
  }
}

function addressOf(code: string, meta: ComplexMeta) {
  const r = regionOf(code);
  return meta.jibun ? `${r.sido} ${r.sigungu} ${meta.umdNm} ${meta.jibun}` : null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const key = process.env.KAKAO_REST_KEY?.trim();
  if (!key) {
    console.log('KAKAO_REST_KEY가 없어 교통 시간은 건너뛰어요');
    return;
  }
  const dataDir = new DataDir(String(args.data ?? join(ROOT, 'data')));
  const routeBudget = new KakaoBudget(join(dataDir.root, 'usage-kakao-route.json'), Number(args.budget ?? 900));
  // 주소·카테고리 검색은 각각 하루 10만 건 무료. 둘을 합쳐 9만 건 안에서 쓴다
  const localBudget = new KakaoBudget(join(dataDir.root, 'usage-kakao-local.json'), 90_000);
  const kakao = new Kakao(key, { route: routeBudget, local: localBudget });
  const transit = dataDir.loadTransit();
  const nearFile = join(dataDir.root, 'transit-near.json');
  const stationFile = join(dataDir.root, 'transit-stations.json');
  const routeFile = join(dataDir.root, 'transit-routes.json');
  const near: NearStore = existsSync(nearFile) ? JSON.parse(readFileSync(nearFile, 'utf8')) : {};
  const stations: StationStore = existsSync(stationFile) ? JSON.parse(readFileSync(stationFile, 'utf8')) : {};
  const routeLog: RouteLog = existsSync(routeFile) ? JSON.parse(readFileSync(routeFile, 'utf8')) : {};
  const today = kstDate();
  const save = () => {
    dataDir.saveTransit(transit);
    writeFileSync(nearFile, JSON.stringify(near));
    writeFileSync(stationFile, JSON.stringify(stations));
    writeFileSync(routeFile, JSON.stringify(routeLog));
    routeBudget.save();
    localBudget.save();
  };

  const all = dataDir
    .regionCodes()
    .flatMap((code) => {
      const store = dataDir.loadRegion(code);
      return [...tradesBySeq(store)].map(([seq, trades]) => ({ code, seq, meta: store.complexes[seq]!, trades }));
    })
    .filter((j) => j.meta)
    .sort((a, b) => b.trades - a.trades);
  const measured = (seq: string) => {
    const e = transit[seq];
    return !!e && !e.est && (e.gangnam ?? e.yeouido ?? e.cityHall) !== null;
  };

  try {
    const targets = {} as Record<Destination, Coord>;
    for (const [k, name] of Object.entries(DESTINATIONS) as [Destination, string][]) {
      const c = await kakao.locate(name, true);
      if (!c) throw new Error(`${name} 위치를 찾지 못했어요`);
      targets[k] = c;
    }
    /** log를 주면 길찾기로 잰 목적지마다 [첫 경로, 최단 경로]를 남긴다 */
    const measure = async (from: Coord, log?: RouteLog[string]) => {
      const out = { gangnam: null, yeouido: null, cityHall: null } as Pick<TransitEntry, Destination>;
      for (const k of Object.keys(targets) as Destination[]) {
        const walk = nearTargetMinutes(from, targets[k]);
        if (walk !== null) {
          out[k] = walk;
          continue;
        }
        const r = await kakao.minutes(from, targets[k]);
        out[k] = r.first;
        if (log && r.first !== null && r.fastest !== null) log[k] = [r.first, r.fastest];
      }
      return out;
    };
    const perTrip = Object.keys(DESTINATIONS).length;

    // 예전에 목적지 역 자신(강남역→강남역)을 재서 비어 있던 역 시간을 걷는 시간으로 채운다
    for (const v of Object.values(near)) {
      const saved = v.station && stations[v.station.id];
      if (!saved) continue;
      for (const k of Object.keys(targets) as Destination[]) {
        if (saved[k] === null) saved[k] = nearTargetMinutes(v.station!, targets[k]);
      }
    }

    // 1. 단지 좌표와 가까운 역
    const toLocate = all.filter((j) => !near[j.seq] && !measured(j.seq));
    console.log(`교통 1단계: 좌표·가까운 역 찾을 단지 ${toLocate.length}곳`);
    let n = 0;
    for (const j of toLocate) {
      if (localBudget.left() < 3) break;
      const address = addressOf(j.code, j.meta);
      const home =
        (address && (await kakao.locate(address))) ??
        (await kakao.locate(`${regionOf(j.code).sigungu} ${j.meta.umdNm} ${j.meta.name}`, true));
      near[j.seq] = { home: home || null, station: home ? await kakao.nearestStation(home) : null, at: today };
      if (++n % 1000 === 0) {
        save();
        console.log(`  ${n}곳 (장소 검색 예산 ${localBudget.left()} 남음)`);
      }
    }

    // 2. 역마다 업무지구까지 시간. 단지가 많이 기대는 역부터. 예전 방식으로 잰 역도 다시 잰다(단지 추정이 모두 역에 기대서 먼저 잰다)
    const useCount = new Map<string, { st: NearStation; n: number }>();
    for (const v of Object.values(near)) {
      const st = v.station;
      if (!st || st.walkM > MAX_WALK_M || stations[st.id]?.route === ROUTE) continue;
      const u = useCount.get(st.id) ?? { st, n: 0 };
      u.n++;
      useCount.set(st.id, u);
    }
    const toMeasure = [...useCount.values()].sort((a, b) => b.n - a.n);
    console.log(`교통 2단계: 잴 역 ${toMeasure.length}곳 · 오늘 길찾기 예산으로 약 ${Math.floor(routeBudget.left() / perTrip)}곳`);
    for (const { st } of toMeasure) {
      if (routeBudget.left() < perTrip) break;
      stations[st.id] = { name: st.name, ...(await measure(st)), at: today, route: ROUTE };
    }

    // 3. 역 기준 추정. 직접 잰 단지는 건드리지 않는다
    let est = 0;
    for (const [seq, v] of Object.entries(near)) {
      if (measured(seq) || !v.station || v.station.walkM > MAX_WALK_M) continue;
      const st = stations[v.station.id];
      if (!st) continue;
      transit[seq] = { ...estimateFromStation(st, v.station.walkM), at: st.at, est: true, via: v.station.name };
      est++;
    }
    console.log(`교통 3단계: 역 기준으로 추정한 단지 ${est}곳`);

    // 4. 남은 길찾기 예산으로 값이 없는 단지(역이 먼 동네)부터, 그다음 거래 많은 단지부터 직접 잰다
    const order = directOrder(all.filter((j) => near[j.seq]?.home), transit, today, CHECK_PER_DAY);
    const empty = order.filter((j) => !hasTime(transit[j.seq])).length;
    console.log(`교통 4단계: 직접 잴 단지 ${order.length}곳 (값이 없는 곳 ${empty}곳)`);
    let exact = 0;
    for (const j of order) {
      if (routeBudget.left() < perTrip) break;
      const log: RouteLog[string] = { at: today };
      const got = { ...(await measure(near[j.seq]!.home!, log)), at: today, route: ROUTE };
      routeLog[j.seq] = log;
      // 경로를 못 찾았으면 있던 추정값은 그대로 둔다
      if (hasTime(got) || !hasTime(transit[j.seq])) transit[j.seq] = got;
      exact++;
    }
    console.log(`교통 4단계: 단지에서 직접 잰 곳 ${exact}곳`);

    const c = checkEstimates(transit, near, stations, targets);
    console.log(
      c.diff === null
        ? '추정 검증: 아직 역 근처에서 직접 잰 단지가 없어요'
        : `추정 검증: 직접 잰 단지 ${c.complexes}곳(${c.pairs}건)과 견주면 직접 − 추정 중앙값 ${c.diff > 0 ? '+' : ''}${c.diff}분 ` +
            `· 평균 차이 ${c.meanAbs!.toFixed(1)}분 · ±5분 안 ${Math.round(c.within5! * 100)}% ` +
            `(역에 들어가는 시간 ${STATION_ENTRY_MIN}분 포함. 중앙값이 0에서 멀면 그만큼 고친다)`,
    );
    const r = compareRoutes(routeLog);
    console.log(
      r.pairs
        ? `경로 비교: 직접 잰 ${r.pairs}건 중 첫 경로(추천)가 최단보다 느린 건 ${r.slower}건` +
            (r.slowerMedian === null ? '' : `, 느린 건은 중앙값 ${r.slowerMedian}분 느림`) +
            ` · 전체 평균 ${r.meanGap!.toFixed(1)}분 (우리는 첫 경로를 쓴다)`
        : '경로 비교: 아직 남긴 경로가 없어요',
    );
  } finally {
    save();
  }
}

// 테스트에서 fastestMinutes만 가져다 쓸 때는 돌지 않는다
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/collect/transit.ts')) {
  main().catch((e) => {
    console.error(`실패: ${(e as Error).message}`);
    process.exit(1);
  });
}
