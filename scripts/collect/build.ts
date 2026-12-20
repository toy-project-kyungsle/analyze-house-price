// 수집 저장소(data/)를 앱이 읽는 형식(public/data)으로 바꾼다.
// 2021.01 이후 매매가 한 건이라도 있는 평형만 넣는다.

import { loadWorkers, lookupWorkers, type WorkersFile } from './workers';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { areaInfo, complexRatio } from '../../shared/area';
import type { AptType, Complex, ComplexSummary, DataIndex, DataMeta, Series } from '../../shared/types';
import { kstDate } from './client';
import { regionOf } from './regions';
import { cleanName, hasFloorTag } from './names';
import { DataDir, type AptginStore, type ComplexMeta, type HouseholdsStore, type TransitStore } from './store';

const countOf = (s: Series) => Object.values(s).reduce((acc, v) => acc + v[1], 0);

function addSeries(into: Series, from: Series) {
  for (const [ym, [sum, n]] of Object.entries(from)) {
    const cur = (into[ym] ??= [0, 0]);
    cur[0] += sum;
    cur[1] += n;
  }
}

/** 묶음 하나로 합친다. 대표 면적·공급면적은 매매가 가장 많은 면적을 따른다. */
function combine(group: AptType[]): AptType {
  const lead = [...group].sort((a, b) => countOf(b.S) - countOf(a.S))[0];
  const merged: AptType = { area: lead.area, supply: lead.supply ?? group.find((t) => t.supply)?.supply ?? null, S: {}, J: {} };
  for (const t of group) {
    addSeries(merged.S, t.S);
    addSeries(merged.J, t.J);
  }
  return merged;
}

/** 이웃끼리 간격 1㎡ 미만이고 묶음 폭이 2㎡ 미만이면 같은 평형(정수로 반올림한 신고, A·B 타입 등) */
const NEAR_GAP = 1.0;
const NEAR_WIDTH = 2.0;
/** 평 표시가 같은 이웃 평형은 한쪽 매매가 5건 미만이고 간격이 2.5㎡ 미만이면 합친다 */
const SAME_LABEL_GAP = 2.5;
const THIN = 5;

/**
 * 가까운 전용면적끼리 합친다.
 * 0.5~1.5㎡ 차이 나는 이웃 평형의 ㎡당 가격 비율은 중앙값 1.00이고 77~81%가 ±10% 안이라 합쳐도 시세가 섞이지 않는다.
 */
export function mergeTypes(types: AptType[]): AptType[] {
  const sorted = [...types].sort((a, b) => a.area - b.area);

  const groups: AptType[][] = [];
  for (const t of sorted) {
    const g = groups.at(-1);
    if (g && t.area - g[g.length - 1].area < NEAR_GAP && t.area - g[0].area < NEAR_WIDTH) g.push(t);
    else groups.push([t]);
  }
  let merged = groups.map(combine);

  const ratio = complexRatio(merged);
  const label = (t: AptType) => areaInfo(t.area, t.supply, ratio).label;
  const out: AptType[] = [];
  const members = new Map<AptType, AptType[]>();
  for (const t of merged) {
    const prev = out.at(-1);
    const prevGroup = prev && members.get(prev);
    if (
      prev && prevGroup &&
      label(prev) === label(t) &&
      t.area - prevGroup[prevGroup.length - 1].area < SAME_LABEL_GAP &&
      Math.min(countOf(prev.S), countOf(t.S)) < THIN
    ) {
      const next = combine([...prevGroup, t]);
      members.delete(prev);
      members.set(next, [...prevGroup, t]);
      out[out.length - 1] = next;
    } else {
      out.push(t);
      members.set(t, [t]);
    }
  }
  merged = out;
  return merged;
}

/**
 * 한 단지가 갈라질 때 붙는 괄호 꼬리표: 고층/저층(지번이 붙기도 한다), 동(101동·A동·가동·51~56동), 지번(894-0).
 * (동아)·(4단지)·(2차)처럼 건설사·단지·차수를 가리키는 괄호는 실제로 다른 단지라 꼬리표로 보지 않는다.
 */
const SPLIT_TAG = /^((고층|저층)\s*[\d-]*|[가-힣A-Za-z]?\d*동|[\d~,\s-]+동|\d+(-\d+)*)$/;

/**
 * 갈라짐 꼬리표만 뗀 이름. '상계주공2(고층)' → '상계주공2', '개운고층' → '개운', '강촌마을(동아)'는 그대로.
 * '저층주공8'처럼 맨 앞의 고층/저층은 단지 이름의 일부라 두고, 끝에 붙은 것만 뗀다.
 */
export const stripSplitTags = (name: string) => {
  const noParen = name.replace(/\s*\(([^)]*)\)/g, (all, inner: string) => (SPLIT_TAG.test(inner.trim()) ? '' : all)).trim();
  const noSuffix = noParen.replace(/(고층|저층)$/, '').trim();
  return noSuffix || noParen;
};

const baseName = (name: string) => stripSplitTags(cleanName(name)).replace(/\s+/g, '');
/** 예전 저장소는 원래 이름을 name에 두었으므로 rawName이 없으면 name을 원래 이름으로 본다 */
const rawOf = (m: Pick<ComplexMeta, 'name' | 'rawName'>) => m.rawName ?? m.name;
const floorOf = (m: Pick<ComplexMeta, 'name' | 'rawName' | 'floorTag'>) => !!m.floorTag || hasFloorTag(rawOf(m));
const mainLot = (jibun?: string) => (jibun ?? '').split('-')[0].replace(/^0+/, '');

interface SplitItem {
  seq: string;
  code: string;
  meta: Pick<ComplexMeta, 'name' | 'rawName' | 'floorTag' | 'umdNm' | 'year' | 'jibun'>;
}

/**
 * 실거래가 데이터에서 한 단지가 고층/저층·동·지번 꼬리표로 갈라진 것을 다시 묶는다.
 * 같은 시군구·법정동에 꼬리표를 뗀 이름이 같고, 다음 중 하나면 같은 단지로 본다.
 *   - 둘 다 원래 이름에 고층/저층이 붙어 있었다(준공연도·지번이 달라도 묶는다)
 *   - 준공연도가 같다
 *   - 지번 본번이 같다(저층을 먼저 지어 준공연도가 1~2년 다르기도 하다)
 * 이름이 지번뿐이면('(432-904)') 묶지 않는다.
 * 돌려주는 값은 묶음마다 seq 목록.
 */
export function splitGroups(items: SplitItem[]): string[][] {
  const buckets = new Map<string, SplitItem[]>();
  for (const it of items) {
    const base = baseName(it.meta.name);
    const key = base ? `${it.code}|${it.meta.umdNm}|${base}` : `seq|${it.seq}`;
    buckets.set(key, [...(buckets.get(key) ?? []), it]);
  }
  const out: string[][] = [];
  for (const list of buckets.values()) {
    // 같은 이름 안에서 연도나 본번으로 이어지는 것끼리 묶는다(union-find)
    const parent = list.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i].meta;
        const b = list[j].meta;
        const bothFloor = floorOf(a) && floorOf(b);
        const sameYear = a.year != null && a.year === b.year;
        const sameLot = !!mainLot(a.jibun) && mainLot(a.jibun) === mainLot(b.jibun);
        if (bothFloor || sameYear || sameLot) parent[find(i)] = find(j);
      }
    }
    const comps = new Map<number, string[]>();
    list.forEach((it, i) => comps.set(find(i), [...(comps.get(find(i)) ?? []), it.seq]));
    out.push(...comps.values());
  }
  return out;
}

interface Source {
  code: string;
  meta: ComplexMeta;
  areas: Map<string, { S: Series; J: Series }>;
  trades: number;
}

/**
 * 묶인 단지의 세대수. 건축물대장은 지번(대지)마다 세므로 지번이 다른 것끼리만 더한다
 * (고층/저층처럼 같은 지번이면 같은 대장이라 한 번만 센다).
 */
export function householdsOf(
  members: { seq: string; src: { meta: Pick<ComplexMeta, 'jibun'> } }[],
  store: HouseholdsStore,
): number | undefined {
  const byLot = new Map<string, number>();
  for (const { seq, src } of members) {
    const v = store[seq]?.v;
    if (v) byLot.set(src.meta.jibun ?? seq, v);
  }
  return byLot.size ? [...byLot.values()].reduce((a, b) => a + b, 0) : undefined;
}

/** 대표 단지부터 잰 교통 시간을 쓴다. 직접 잰 값이 역 기준 추정보다 먼저다. 못 잰 곳(null)은 뺀다 */
function transitOf(lead: string, seqs: string[], store: TransitStore): Complex['transit'] {
  const entries = [lead, ...seqs].map((s) => store[s]).filter((x) => x && (x.gangnam ?? x.yeouido ?? x.cityHall) !== null);
  const e = entries.find((x) => !x!.est) ?? entries[0];
  if (!e) return undefined;
  const out: NonNullable<Complex['transit']> = {};
  if (e.gangnam !== null) out.gangnam = e.gangnam;
  if (e.yeouido !== null) out.yeouido = e.yeouido;
  if (e.cityHall !== null) out.cityHall = e.cityHall;
  if (e.est) out.via = e.via ?? '가까운 역';
  return out;
}

function supplyStatsOf(store: AptginStore, code: string): Complex['supplyStats'] {
  const e = store[code];
  return e && { code, population: e.population, populationYm: e.populationYm, moveIns: e.moveIns, at: e.at };
}

function workersOf(w: WorkersFile | null, sido: string, sigungu: string): Complex['workers'] {
  const value = w ? lookupWorkers(w.bySido, sido, sigungu) : undefined;
  return value === undefined ? undefined : { value, source: w!.source };
}

export function buildAppData(dataRoot: string, out: string, from = '202101'): number {
  const dir = new DataDir(dataRoot);
  const supply = dir.loadSupply();
  const households = dir.loadHouseholds();
  const transit = dir.loadTransit();
  const aptgin = dir.loadAptgin();
  const workers = loadWorkers();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'apt'), { recursive: true });

  // 단지(aptSeq) → 지역별 원본. API가 이웃 구 단지를 함께 돌려주기도 해서 같은 단지가 여러 지역 파일에 있다.
  const bySeq = new Map<string, Source[]>();
  for (const code of dir.regionCodes().sort()) {
    const store = dir.loadRegion(code);
    const local = new Map<string, Source>();
    for (const kind of ['S', 'J'] as const) {
      for (const [ym, agg] of Object.entries(store.months[kind])) {
        if (ym < from) continue;
        for (const [seq, byArea] of Object.entries(agg)) {
          const meta = store.complexes[seq];
          if (!meta) continue;
          let src = local.get(seq);
          if (!src) local.set(seq, (src = { code, meta, areas: new Map(), trades: 0 }));
          for (const [area, v] of Object.entries(byArea)) {
            const t = src.areas.get(area) ?? { S: {}, J: {} };
            src.areas.set(area, t);
            t[kind][ym] = v;
            if (kind === 'S') src.trades += v[1];
          }
        }
      }
    }
    for (const [seq, src] of local) bySeq.set(seq, [...(bySeq.get(seq) ?? []), src]);
  }

  // 단지마다 거래가 가장 많은 지역 하나만 쓴다. 이웃 구 응답에 섞여 온 몇 건은 본 지역 거래와 겹칠 수 있어 더하지 않는다.
  // 그다음 고층/저층처럼 갈라진 단지를 묶는다.
  const primary = new Map<string, Source>();
  for (const [seq, sources] of bySeq) primary.set(seq, sources.reduce((a, b) => (b.trades > a.trades ? b : a)));
  const groups = splitGroups([...primary].map(([seq, src]) => ({ seq, code: src.code, meta: src.meta })));

  const index: ComplexSummary[] = [];
  for (const seqs of groups) {
    const members = seqs.map((seq) => ({ seq, src: primary.get(seq)! }));
    const lead = members.reduce((a, b) => (b.src.trades > a.src.trades ? b : a));
    const raw: AptType[] = members.flatMap(({ seq, src }) =>
      [...src.areas].map(([area, t]) => ({ area: Number(area), supply: supply[seq]?.[area]?.v ?? null, S: t.S, J: t.J })),
    );
    const types = mergeTypes(raw).filter((t) => countOf(t.S) > 0);
    if (!types.length) continue;

    const region = regionOf(lead.src.code);
    const m = lead.src.meta;
    const merged = members.length > 1;
    const name = cleanName(m.name);
    const base = {
      key: lead.seq,
      name: merged ? stripSplitTags(name) : name,
      sido: region.sido,
      sigungu: region.sigungu,
      dong: m.umdNm,
      jibun: m.jibun,
      year: m.year ?? null,
    };
    const raws = [...new Set(members.map((x) => rawOf(x.src.meta)))];
    const aliases = merged && raws.length > 1 ? raws : undefined;
    const hh = householdsOf(members, households);
    const json = JSON.stringify({
      ...base,
      aliases,
      types,
      households: hh,
      transit: transitOf(lead.seq, seqs, transit),
      workers: workersOf(workers, region.sido, region.sigungu),
      supplyStats: supplyStatsOf(aptgin, lead.src.code),
    } satisfies Complex);
    // 예전 링크(합쳐진 단지 키)도 열리도록 같은 내용을 둔다
    for (const { seq } of members) writeFileSync(join(out, 'apt', `${seq}.json`), json);
    index.push({ ...base, ...(hh ? { households: hh } : {}), areas: types.map((t) => t.area), ...(aliases ? { aliases } : {}) });
  }

  index.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const meta: DataMeta = { updatedAt: kstDate() };
  writeFileSync(join(out, 'meta.json'), JSON.stringify(meta));
  writeFileSync(join(out, 'index.json'), JSON.stringify({ ...meta, complexes: index } satisfies DataIndex));
  return index.length;
}
