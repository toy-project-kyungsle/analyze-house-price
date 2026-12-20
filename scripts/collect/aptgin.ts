// 부동산지인에서 시군구별 인구수와 연도별 입주물량을 받는다(보고서 PART1 공급).
//
//   npm run aptgin                        수도권, 받은 지 30일이 안 된 시군구는 건너뛴다
//   npm run aptgin -- --max-age 0         모두 다시 받기
//   npm run aptgin -- --regions 41410     군포시만
//
// 가이드가 공급을 부동산지인 값(인구수, 수요/입주의 연도별 입주물량)으로 평가해서, 같은 숫자를 쓰려고 같은 곳에서 받는다.
// 로그인 없이 보이는 두 화면(수요/입주, 인구/세대수)이 부르는 요청을 시군구마다 한 번씩, 천천히 부른다.
// 보고서에 필요한 숫자(인구수 하나, 해마다 입주량 하나)만 남긴다.
//
//   입주물량: getGin0501의 해마다 lawd_ent_cnt(분양 + 임대). 군포시 2029년 1,889 = 분양 1,511 + 임대 378
//   인구수:   getGin0405의 연도별 인구(bList) 중 최신 해. 행정안전부 주민등록 인구, 기준 달은 getAllUpdateDt의 02번
// 두 요청 모두 그 기준 달을 넘겨야 값이 온다(빠지면 빈 목록이 온다).
//
// 화면이 바뀌어 못 읽으면 그 시군구는 예전 값을 그대로 두고, 실패를 로그에 남긴다.

import { join } from 'node:path';
import { kstDate } from './client';
import { parseArgs, ROOT } from './cli';
import { resolveRegions } from './regions';
import { DataDir, type AptginEntry } from './store';

const HOST = 'https://aptgin.com';
/** 요청 사이 간격(ms). 시군구 80곳이면 4분쯤 걸린다 */
const INTERVAL_MS = 1500;
const RETRIES = 3;
/** 가져온 지 이만큼 안 됐으면 다시 받지 않는다(일) */
const MAX_AGE_DAYS = 30;

const loc = (code: string) => `${code}00000`;

/** 'YYYYMM' 앞뒤 달 */
function shiftYm(ym: string, months: number): string {
  const i = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(4, 6)) - 1 + months;
  return `${Math.floor(i / 12)}${String((i % 12) + 1).padStart(2, '0')}`;
}

/** 수요/입주 화면이 보내는 값. year 앞뒤 해가 응답에 들어가는 범위를 정한다 */
export function supplyParams(code: string, genYm: string, today: string): Record<string, string> {
  const year = Number(today.slice(0, 4));
  const nowYm = today.slice(0, 7).replace('-', '');
  return {
    loc: loc(code),
    lv: '2',
    aptType: '1', // 아파트
    year: String(year),
    genDt02YM: genYm,
    frDate: nowYm,
    toDate: shiftYm(nowYm, 12),
    baseDt: String(year),
    baseBf01Dt: String(year - 1),
    baseAf01Dt: String(year + 1),
    baseAf02Dt: String(year + 2),
    baseAf03Dt: String(year + 3),
    baseAf04Dt: String(year + 4),
    dosigu_yn: 'N',
  };
}

/** 인구/세대수 화면이 보내는 값 */
export function populationParams(code: string, genYm: string): Record<string, string> {
  const y = Number(genYm.slice(0, 4));
  return {
    lv: '2',
    genDt02YM: genYm,
    genDt02YMS: `${y}01`,
    genDt02M: genYm.slice(4, 6),
    genDt02Bf00Y: String(y),
    genDt02Bf01Y: String(y - 1),
    genDt02Bf02Y: String(y - 2),
    genDt02Bf02YM: shiftYm(genYm, -24),
    dosigu_yn: 'N',
    loc: loc(code),
  };
}

/** getAllUpdateDt에서 행정안전부 인구 자료의 기준 달('YYYYMM'). 못 찾으면 null */
export function populationMonth(body: unknown): string | null {
  if (!Array.isArray(body)) return null;
  const row = body.find((r) => r?.code === '02');
  const m = /^(\d{4})-(\d{2})/.exec(String(row?.gen_dt ?? ''));
  return m ? `${m[1]}${m[2]}` : null;
}

/** getGin0501 응답 → 해('2027') → 입주량. from 해부터만 남긴다. 모양이 다르면 null */
export function parseMoveIns(body: unknown, from: number): Record<string, number> | null {
  const rows = Array.isArray(body) && Array.isArray(body[0]) ? (body[0] as unknown[]) : null;
  if (!rows?.length) return null;
  const out: Record<string, number> = {};
  for (const r of rows) {
    const row = r as { yyyy?: unknown; lawd_ent_cnt?: unknown };
    const year = Number(row.yyyy);
    const n = Number(row.lawd_ent_cnt);
    if (!Number.isInteger(year) || !Number.isFinite(n) || n < 0) return null;
    if (year >= from) out[year] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** getGin0405 응답 → 최신 해 인구수. 모양이 다르면 null */
export function parsePopulation(body: unknown): { year: number; value: number } | null {
  const list = (body as { bList?: unknown })?.bList;
  if (!Array.isArray(list)) return null;
  const rows = list
    .map((r) => ({ year: Number(r?.POPUL_YYYY), value: Number(r?.POPUL) }))
    .filter((r) => Number.isInteger(r.year) && Number.isFinite(r.value) && r.value > 0);
  return rows.length ? rows.reduce((a, b) => (b.year > a.year ? b : a)) : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let last = 0;

/** 화면이 보내는 것처럼 폼으로 POST하고 JSON을 받는다. 네트워크 오류·5xx는 몇 번 다시 해 본다 */
async function post(path: string, form: Record<string, string> = {}): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const wait = last + INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(`${HOST}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          'User-Agent': 'Mozilla/5.0',
        },
        body: new URLSearchParams(form),
      });
      if (res.status >= 500 && attempt < RETRIES) continue;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt >= RETRIES) throw e;
      await sleep(INTERVAL_MS * attempt * 2);
    }
  }
}

const ageDays = (at: string, today: string) => (Date.parse(today) - Date.parse(at)) / 86_400_000;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dataDir = new DataDir(String(args.data ?? join(ROOT, 'data')));
  const regions = resolveRegions(String(args.regions ?? 'capital'));
  const maxAge = Number(args['max-age'] ?? MAX_AGE_DAYS);
  const today = kstDate();
  const store = dataDir.loadAptgin();

  const todo = regions.filter((r) => {
    const e = store[r.code];
    return !e || ageDays(e.at, today) >= maxAge;
  });
  if (!todo.length) {
    console.log(`공급: ${regions.length}곳 모두 ${maxAge}일 안에 받아서 건너뛰어요`);
    return;
  }

  const genYm = populationMonth(await post('/home/getAllUpdateDt.json'));
  if (!genYm) throw new Error('부동산지인 인구 자료의 기준 달을 찾지 못했어요(getAllUpdateDt 모양이 바뀌었을 수 있어요)');
  const from = Number(today.slice(0, 4)) - 1;
  console.log(`공급: ${todo.length}곳 받기 (인구 ${genYm.slice(0, 4)}.${genYm.slice(4)} 기준)`);

  const failed: string[] = [];
  for (const r of todo) {
    const name = `${r.sido} ${r.sigungu}`;
    try {
      const moveIns = parseMoveIns(await post('/home/gin05/getGin0501', supplyParams(r.code, genYm, today)), from);
      const pop = parsePopulation(await post('/home/gin04/getGin0405', populationParams(r.code, genYm)));
      if (!moveIns || !pop) throw new Error(`${moveIns ? '' : '입주물량 '}${pop ? '' : '인구수 '}응답을 읽지 못했어요`);
      const entry: AptginEntry = { at: today, populationYm: genYm, population: pop.value, moveIns };
      store[r.code] = entry;
      dataDir.saveAptgin(store); // 중간에 멈춰도 받은 데까지 남긴다
      const next = [1, 2, 3, 4].map((d) => from + d).map((y) => `${y} ${moveIns[y] ?? '-'}`).join(' · ');
      console.log(`  ${name}: 인구 ${pop.value.toLocaleString()} · 입주 ${next}`);
    } catch (e) {
      failed.push(name);
      console.warn(`  ${name}: 실패 (${(e as Error).message}) · 예전 값을 그대로 둬요`);
    }
  }
  console.log(`공급: ${todo.length - failed.length}곳 받음${failed.length ? `, ${failed.length}곳 실패(${failed.join(', ')})` : ''}`);
  if (failed.length === todo.length) process.exit(1);
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/collect/aptgin.ts')) {
  main().catch((e) => {
    console.error(`실패: ${(e as Error).message}`);
    process.exit(1);
  });
}
