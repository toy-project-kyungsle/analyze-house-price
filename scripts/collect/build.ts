// 수집 저장소(data/)를 앱이 읽는 형식(public/data)으로 바꾼다.
// 2021.01 이후 매매가 한 건이라도 있는 평형만 넣는다.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AptType, Complex, ComplexSummary, DataIndex, Series } from '../../src/lib/types';
import { kstDate } from './client';
import { regionOf } from './regions';
import { DataDir } from './store';

/** 전용면적이 0.5㎡ 미만으로 차이 나면 같은 평형(A·B·C 타입 등)으로 본다 */
const SAME_TYPE_GAP = 0.5;

function addSeries(into: Series, from: Series) {
  for (const [ym, [sum, n]] of Object.entries(from)) {
    const cur = (into[ym] ??= [0, 0]);
    cur[0] += sum;
    cur[1] += n;
  }
}

const countOf = (s: Series) => Object.values(s).reduce((acc, v) => acc + v[1], 0);

/** 가까운 전용면적끼리 합친다. 대표 면적과 공급면적은 매매가 가장 많은 면적을 따른다. */
export function mergeTypes(types: AptType[]): AptType[] {
  const sorted = [...types].sort((a, b) => a.area - b.area);
  const groups: AptType[][] = [];
  for (const t of sorted) {
    const last = groups.at(-1);
    if (last && t.area - last[last.length - 1].area < SAME_TYPE_GAP) last.push(t);
    else groups.push([t]);
  }
  return groups.map((g) => {
    const lead = [...g].sort((a, b) => countOf(b.S) - countOf(a.S))[0];
    const merged: AptType = { area: lead.area, supply: lead.supply ?? g.find((t) => t.supply)?.supply ?? null, S: {}, J: {} };
    for (const t of g) {
      addSeries(merged.S, t.S);
      addSeries(merged.J, t.J);
    }
    return merged;
  });
}

export function buildAppData(dataRoot: string, out: string, from = '202101'): number {
  const dir = new DataDir(dataRoot);
  const supply = dir.loadSupply();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'apt'), { recursive: true });

  const index: ComplexSummary[] = [];
  for (const code of dir.regionCodes().sort()) {
    const store = dir.loadRegion(code);
    const region = regionOf(code);

    // 단지 → 면적 → { S, J }
    const bySeq = new Map<string, Map<string, { S: Series; J: Series }>>();
    for (const kind of ['S', 'J'] as const) {
      for (const [ym, agg] of Object.entries(store.months[kind])) {
        if (ym < from) continue;
        for (const [seq, byArea] of Object.entries(agg)) {
          const areas = bySeq.get(seq) ?? new Map();
          bySeq.set(seq, areas);
          for (const [area, v] of Object.entries(byArea)) {
            const t = areas.get(area) ?? { S: {}, J: {} };
            areas.set(area, t);
            t[kind][ym] = v;
          }
        }
      }
    }

    for (const [seq, areas] of bySeq) {
      // 전세만 있는 면적도 합칠 때 쓰고, 합친 뒤 매매가 없는 평형은 뺀다
      const types = mergeTypes(
        [...areas].map(([area, t]) => ({ area: Number(area), supply: supply[seq]?.[area]?.v ?? null, S: t.S, J: t.J })),
      ).filter((t) => countOf(t.S) > 0);
      const meta = store.complexes[seq];
      if (!types.length || !meta) continue;

      const base = { key: seq, name: meta.name, sido: region.sido, sigungu: region.sigungu, dong: meta.umdNm, year: meta.year ?? null };
      const complex: Complex = { ...base, types };
      writeFileSync(join(out, 'apt', `${seq}.json`), JSON.stringify(complex));
      index.push({ ...base, areas: types.map((t) => t.area) });
    }
  }

  index.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const data: DataIndex = { updatedAt: kstDate(), complexes: index };
  writeFileSync(join(out, 'index.json'), JSON.stringify(data));
  return index.length;
}
