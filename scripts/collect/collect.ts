// 실거래가·건축물대장 수집기. 하루 호출 한도 안에서 가장 쓸모 있는 것부터 받는다.
//
//   npm run collect -- --regions seoul
//   npm run collect -- --regions 11230 --from 202401 --dry-run
//
// 순서(매매·전월세는 한도가 따로라 각자 동시에 진행)
//   1. 최근 3개월 다시 받기: 신고 기한(30일)과 해제 신고 때문에 최근 달은 계속 바뀐다
//   2. 3~12개월 전 달 중 30일 넘게 안 본 달 다시 받기: 늦은 해제 반영
//   3. 아직 안 받은 달 채우기: 시군구 하나씩 끝까지 채워서 화면에 바로 쓸 수 있게 한다
//   4. 공급면적 찾기: 거래 많은 단지부터
//
// 중간에 멈춰도(한도 초과, Ctrl+C) 받은 데까지는 저장되고 다음 실행에서 이어 받는다.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diffMonths, monthRange } from '../../src/lib/month';
import { Budget, Client, KeyRejected, kstDate, pool, QuotaExceeded, type ApiName } from './client';
import { resolveRegions } from './regions';
import { DataDir, type Kind, type RegionStore } from './store';
import { lookupSupply } from './supply';
import { applyMonth, fetchMonth } from './transactions';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) args[k] = v;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i];
    else args[k] = true;
  }
  return args;
}

function loadKey(): string {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY.trim();
  const env = join(ROOT, '.env');
  if (existsSync(env)) {
    const line = readFileSync(env, 'utf8').split('\n').find((l) => l.startsWith('DATA_GO_KR_KEY='));
    if (line) return line.slice('DATA_GO_KR_KEY='.length).trim();
  }
  throw new Error('DATA_GO_KR_KEY가 없어요. .env 파일이나 환경변수에 넣어 주세요');
}

const kstYm = () => kstDate().replace(/-/g, '').slice(0, 6);
const daysSince = (iso: string) => (Date.now() - Date.parse(iso)) / 86_400_000;

interface Task {
  kind: Kind;
  region: string;
  ym: string;
  why: 'recent' | 'recheck' | 'backfill';
}

/** 받을 달 목록을 우선순위대로 만든다 */
function plan(stores: RegionStore[], kind: Kind, from: string, now: string): Task[] {
  const recent: Task[] = [];
  const recheck: Task[] = [];
  const backfill: Task[] = [];
  for (const s of stores) {
    // 시군구 하나씩, 그 안에서는 최근 달부터 채운다
    for (const ym of monthRange(from, now).reverse()) {
      const at = s.fetched[kind][ym];
      const age = diffMonths(now, ym);
      if (!at) backfill.push({ kind, region: s.code, ym, why: 'backfill' });
      else if (age < 3 && daysSince(at) > 0.8) recent.push({ kind, region: s.code, ym, why: 'recent' });
      else if (age < 12 && daysSince(at) > 30) recheck.push({ kind, region: s.code, ym, why: 'recheck' });
    }
  }
  return [...recent, ...recheck, ...backfill];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const regions = resolveRegions(String(args.regions ?? 'seoul'));
  const now = kstYm();
  const from = String(args.from ?? '202101');
  const concurrency = Number(args.concurrency ?? 4);
  const dataDir = new DataDir(String(args.data ?? join(ROOT, 'data')));
  // 개발계정 한도는 API마다 하루 10,000회. 여유를 남긴다.
  const limit = Number(args.budget ?? 9500);
  const budget = new Budget(dataDir.usageFile, { trade: limit, rent: limit, bld: limit });

  const stores = new Map(regions.map((r) => [r.code, dataDir.loadRegion(r.code)]));
  const tasks = { S: plan([...stores.values()], 'S', from, now), J: plan([...stores.values()], 'J', from, now) };

  const count = (t: Task[], why: Task['why']) => t.filter((x) => x.why === why).length;
  console.log(`지역 ${regions.length}곳 · ${from}~${now}`);
  for (const k of ['S', 'J'] as const) {
    const api: ApiName = k === 'S' ? 'trade' : 'rent';
    console.log(
      `  ${k === 'S' ? '매매' : '전세'}: 최근 ${count(tasks[k], 'recent')} · 재확인 ${count(tasks[k], 'recheck')} · 새로 ${count(tasks[k], 'backfill')}달 (남은 예산 ${budget.left(api)})`,
    );
  }
  if (args['dry-run']) return;

  const client = new Client(loadKey(), budget);
  const stopped = new Set<ApiName>();
  const dirty = new Set<string>();
  let fatal: Error | null = null;

  const saveAll = () => {
    for (const code of dirty) dataDir.saveRegion(stores.get(code)!);
    dirty.clear();
    budget.save();
  };
  process.on('SIGINT', () => {
    console.log('\n멈춤: 받은 데까지 저장해요');
    saveAll();
    process.exit(130);
  });
  const saver = setInterval(saveAll, 15_000);

  async function runKind(kind: Kind) {
    const api: ApiName = kind === 'S' ? 'trade' : 'rent';
    let done = 0;
    await pool(
      tasks[kind],
      concurrency,
      async (t) => {
        try {
          const items = await fetchMonth(client, kind, t.region, t.ym);
          applyMonth(stores.get(t.region)!, kind, t.ym, items);
          dirty.add(t.region);
          if (++done % 50 === 0) console.log(`  ${api} ${done}/${tasks[kind].length} (예산 ${budget.left(api)} 남음)`);
        } catch (e) {
          if (e instanceof QuotaExceeded) stopped.add(api);
          else if (e instanceof KeyRejected) {
            stopped.add(api);
            fatal = e;
          } else console.warn(`  ! ${api} ${t.region} ${t.ym}: ${(e as Error).message}`);
        }
      },
      () => stopped.has(api),
    );
    console.log(`${api}: ${done}달 받음${stopped.has(api) ? ' (한도 또는 키 문제로 멈춤)' : ''}`);
  }

  await Promise.all([runKind('S'), runKind('J')]);
  saveAll();

  if (!args['skip-supply']) await collectSupply(client, dataDir, [...stores.values()], stopped, concurrency);

  clearInterval(saver);
  saveAll();
  console.log(`오늘 쓴 호출: 매매 ${budget.used('trade')} · 전월세 ${budget.used('rent')} · 건축물대장 ${budget.used('bld')}`);
  console.log(`요청 간격(ms): 매매 ${client.intervalOf('trade')} · 전월세 ${client.intervalOf('rent')} · 건축물대장 ${client.intervalOf('bld')}`);
  if (fatal) throw fatal;
}

/** 공급면적이 없는 평형을 거래 많은 단지부터 찾는다. 못 찾은 평형은 30일 뒤에 다시 본다. */
async function collectSupply(client: Client, dataDir: DataDir, stores: RegionStore[], stopped: Set<ApiName>, concurrency: number) {
  const supply = dataDir.loadSupply();
  const jobs: { store: RegionStore; seq: string; areas: string[]; trades: number }[] = [];
  for (const s of stores) {
    const counts = new Map<string, Map<string, number>>();
    for (const agg of Object.values(s.months.S)) {
      for (const [seq, byArea] of Object.entries(agg)) {
        const m = counts.get(seq) ?? new Map();
        for (const [area, [, n]] of Object.entries(byArea)) m.set(area, (m.get(area) ?? 0) + n);
        counts.set(seq, m);
      }
    }
    for (const [seq, byArea] of counts) {
      const areas = [...byArea.keys()].filter((a) => {
        const e = supply[seq]?.[a];
        return !e || (e.v === null && daysSince(e.at) > 30);
      });
      if (areas.length) jobs.push({ store: s, seq, areas, trades: [...byArea.values()].reduce((x, y) => x + y, 0) });
    }
  }
  jobs.sort((a, b) => b.trades - a.trades);
  if (!jobs.length) return;
  console.log(`공급면적: 단지 ${jobs.length}곳 (남은 예산 ${client.budget.left('bld')})`);

  const today = kstDate();
  let done = 0;
  let found = 0;
  await pool(
    jobs,
    concurrency,
    async (j) => {
      try {
        const meta = j.store.complexes[j.seq];
        const res = await lookupSupply(client, j.store.code, meta, j.areas);
        const entry = (supply[j.seq] ??= {});
        for (const [a, v] of Object.entries(res)) {
          entry[a] = { v, at: today };
          if (v) found++;
        }
        if (++done % 100 === 0) {
          dataDir.saveSupply(supply);
          console.log(`  bld ${done}/${jobs.length} (예산 ${client.budget.left('bld')} 남음)`);
        }
      } catch (e) {
        if (e instanceof QuotaExceeded || e instanceof KeyRejected) stopped.add('bld');
        else console.warn(`  ! bld ${j.seq}: ${(e as Error).message}`);
      }
    },
    () => stopped.has('bld'),
  );
  dataDir.saveSupply(supply);
  console.log(`공급면적: 단지 ${done}곳 조회, 평형 ${found}개 찾음`);
}

main().catch((e) => {
  console.error(`실패: ${(e as Error).message}`);
  process.exit(1);
});
