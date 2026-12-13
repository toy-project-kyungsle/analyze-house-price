// 단지에서 업무지구(강남·여의도·시청)까지 대중교통 시간을 카카오 길찾기로 잰다.
//
//   KAKAO_REST_KEY=... npm run transit -- --budget 900
//
// 카카오 대중교통 API는 브라우저에서 부를 수 없고(CORS 막힘) REST 키는 감춰야 해서, GitHub Actions에서만 돈다.
// 무료 한도는 하루 1,000건이라 예산(기본 900)을 넘기지 않고, 거래 많은 단지부터 조금씩 채운다.
// 출발 시각을 정할 수 없어 부르는 시각 기준이다. 그래서 낮(Actions 11시 KST)에 돌린다.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kstDate } from './client';
import { parseArgs, ROOT } from './cli';
import { regionOf } from './regions';
import { DataDir, tradesBySeq, type ComplexMeta, type TransitEntry } from './store';

const HOST = 'https://dapi.kakao.com';
const INTERVAL_MS = 250; // 초당 4건을 넘지 않게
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

/** 길찾기 응답에서 가장 빠른 경로(분). 경로가 없으면 null */
export function fastestMinutes(body: { status?: string; routes?: { properties?: { totalTime?: number } }[] }): number | null {
  if (body.status !== 'OK' || !body.routes?.length) return null;
  const secs = body.routes.map((r) => r.properties?.totalTime).filter((t): t is number => typeof t === 'number' && t > 0);
  return secs.length ? Math.round(Math.min(...secs) / 60) : null;
}

class Kakao {
  private next = 0;
  constructor(
    private key: string,
    private budget: { route: KakaoBudget; local: KakaoBudget },
  ) {}

  private async get(budget: KakaoBudget, path: string, params: Record<string, string>) {
    budget.take();
    const wait = this.next - Date.now();
    this.next = Math.max(Date.now(), this.next) + INTERVAL_MS;
    if (wait > 0) await sleep(wait);
    const res = await fetch(`${HOST}${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `KakaoAK ${this.key}` },
      signal: AbortSignal.timeout(20_000),
    });
    // 한도 초과·키 문제는 더 불러도 소용없으니 바로 멈춘다
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      throw new Error(`카카오가 거절했어요 (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    if (!res.ok) return null;
    return res.json();
  }

  async locate(query: string, keyword = false): Promise<Coord | null> {
    const path = keyword ? '/v2/local/search/keyword.json' : '/v2/local/search/address.json';
    const body = await this.get(this.budget.local, path, { query, size: '1' });
    const doc = body?.documents?.[0];
    return doc ? { x: doc.x, y: doc.y } : null;
  }

  async minutes(from: Coord, to: Coord): Promise<number | null> {
    const body = await this.get(this.budget.route, '/v2/routing/publictraffic', {
      start_x: from.x,
      start_y: from.y,
      end_x: to.x,
      end_y: to.y,
    });
    return body ? fastestMinutes(body) : null;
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
  const localBudget = new KakaoBudget(join(dataDir.root, 'usage-kakao-local.json'), 5000);
  const kakao = new Kakao(key, { route: routeBudget, local: localBudget });
  const transit = dataDir.loadTransit();
  const today = kstDate();

  const jobs = dataDir
    .regionCodes()
    .flatMap((code) => {
      const store = dataDir.loadRegion(code);
      return [...tradesBySeq(store)]
        .filter(([seq]) => {
          // 하나도 못 잰 단지는 30일 뒤에 다시 잰다
          const e = transit[seq];
          return !e || (e.gangnam === null && e.yeouido === null && e.cityHall === null && Date.now() - Date.parse(e.at) > 30 * 86_400_000);
        })
        .map(([seq, trades]) => ({ code, seq, meta: store.complexes[seq]!, trades }));
    })
    .filter((j) => j.meta)
    .sort((a, b) => b.trades - a.trades);
  const perComplex = Object.keys(DESTINATIONS).length;
  console.log(`교통 시간: 남은 단지 ${jobs.length}곳 · 오늘 예산으로 약 ${Math.floor(routeBudget.left() / perComplex)}곳`);

  try {
    const targets = {} as Record<Destination, Coord>;
    for (const [k, name] of Object.entries(DESTINATIONS) as [Destination, string][]) {
      const c = await kakao.locate(name, true);
      if (!c) throw new Error(`${name} 위치를 찾지 못했어요`);
      targets[k] = c;
    }

    let done = 0;
    for (const j of jobs) {
      if (routeBudget.left() < perComplex) break;
      const address = addressOf(j.code, j.meta);
      const home =
        (address && (await kakao.locate(address))) ??
        (await kakao.locate(`${regionOf(j.code).sigungu} ${j.meta.umdNm} ${j.meta.name}`, true));
      const entry: TransitEntry = { gangnam: null, yeouido: null, cityHall: null, at: today };
      if (home) for (const k of Object.keys(targets) as Destination[]) entry[k] = await kakao.minutes(home, targets[k]);
      transit[j.seq] = entry;
      if (++done % 50 === 0) {
        dataDir.saveTransit(transit);
        console.log(`  ${done}곳 (남은 예산 ${routeBudget.left()})`);
      }
    }
    console.log(`교통 시간: ${done}곳 잼`);
  } finally {
    dataDir.saveTransit(transit);
    routeBudget.save();
    localBudget.save();
  }
}

// 테스트에서 fastestMinutes만 가져다 쓸 때는 돌지 않는다
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/collect/transit.ts')) {
  main().catch((e) => {
    console.error(`실패: ${(e as Error).message}`);
    process.exit(1);
  });
}
