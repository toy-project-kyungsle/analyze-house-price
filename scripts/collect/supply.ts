// 건축물대장(전유공용면적)으로 평형의 공급면적을 찾는다.
// 공급면적 = 전유 + 주거공용(계단실·승강기·복도·벽체 등). 주차장·관리사무소 같은 기타공용은 뺀다.
//
// 단지 전체는 수천 행이라(한 번에 100행) 다 받지 않는다.
// 그 평형이 거래된 동만 조회하고, 첫 페이지에서 같은 전용면적 호를 찾으면 멈춘다.

import type { Client } from './client';
import type { ComplexMeta } from './store';

interface Row {
  dongNm?: string;
  hoNm?: string;
  exposPubuseGbCdNm?: string;
  mainPurpsCdNm?: string;
  etcPurps?: string;
  area?: number | string;
}

const RESIDENTIAL = /계단|승강|엘리베이터|엘레베이터|E\/?V|복도|홀|벽체|현관|코어|주거공용/i;
const NOT_RESIDENTIAL =
  /주차|관리|경비|노인|경로|유아|어린이|보육|주민|공동시설|커뮤니티|휘트니스|도서|기계|전기|발전|펌프|대피|쓰레기|창고|상가|근린|정화조|저수조|물탱크|방재|MDF|보일러/;
const FACILITY = /부대|복리|근린|판매|업무/;

export function isResidentialCommon(r: Row): boolean {
  if (r.exposPubuseGbCdNm !== '공용') return false;
  if (FACILITY.test(r.mainPurpsCdNm ?? '')) return false;
  const purpose = r.etcPurps || r.mainPurpsCdNm || '';
  return RESIDENTIAL.test(purpose) && !NOT_RESIDENTIAL.test(purpose);
}

/** 호별로 전유·주거공용 면적을 더한다 */
export function unitsOf(rows: Row[]) {
  const units = new Map<string, { excl: number; common: number }>();
  for (const r of rows) {
    const key = `${r.dongNm ?? ''}|${r.hoNm ?? ''}`;
    const u = units.get(key) ?? { excl: 0, common: 0 };
    const a = Number(r.area) || 0;
    if (r.exposPubuseGbCdNm === '전유') u.excl += a;
    else if (isResidentialCommon(r)) u.common += a;
    units.set(key, u);
  }
  return [...units.values()];
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** 찾은 공급면적. 공용이 안 잡히거나 비율이 이상하면(전용의 1.1~1.7배 밖) 버린다. */
export function matchSupply(rows: Row[], area: number): number | null {
  const hits = unitsOf(rows)
    .filter((u) => Math.abs(u.excl - area) < 0.02 && u.common > 0)
    .map((u) => u.excl + u.common)
    .filter((s) => s / area >= 1.1 && s / area <= 1.7);
  return hits.length ? Math.round(median(hits) * 100) / 100 : null;
}

async function fetchRows(client: Client, meta: ComplexMeta, sgg: string, dongNm?: string): Promise<Row[]> {
  const body = await client.get('bld', {
    sigunguCd: sgg,
    bjdongCd: meta.umdCd!,
    platGbCd: meta.landCd === '2' ? '1' : '0', // 실거래 landCd 1 대지 · 2 산 → 대장 0 대지 · 1 산
    bun: (meta.bonbun ?? '').padStart(4, '0'),
    ji: (meta.bubun ?? '').padStart(4, '0'),
    numOfRows: '100',
    pageNo: '1',
    _type: 'json',
    ...(dongNm ? { dongNm } : {}),
  });
  const items = JSON.parse(body)?.response?.body?.items;
  const item = items && typeof items === 'object' ? items.item : null;
  return Array.isArray(item) ? item : item ? [item] : [];
}

/**
 * 한 단지의 여러 평형을 한꺼번에 찾는다. 호출은 maxCalls를 넘지 않는다.
 * 대장을 조회할 수 없는 단지(법정동 코드·본번 없음)는 빈 결과.
 */
export async function lookupSupply(
  client: Client,
  sgg: string,
  meta: ComplexMeta,
  areas: string[],
  maxCalls = 4,
): Promise<Record<string, number | null>> {
  const result: Record<string, number | null> = Object.fromEntries(areas.map((a) => [a, null]));
  if (!meta.umdCd || !meta.bonbun) return result;

  // 거래가 많았던 동부터, 마지막엔 동 조건 없이 한 번
  const queries: (string | undefined)[] = [];
  for (const a of areas) for (const d of meta.dongs?.[a] ?? []) if (!queries.includes(d)) queries.push(d);
  queries.push(undefined);

  let calls = 0;
  for (const dong of queries) {
    const pending = areas.filter((a) => result[a] === null);
    if (!pending.length || calls >= maxCalls) break;
    // 이 동에서 거래된 평형이 남아 있을 때만 조회한다(마지막 전체 조회는 항상)
    if (dong && !pending.some((a) => meta.dongs?.[a]?.includes(dong))) continue;
    calls++;
    const rows = await fetchRows(client, meta, sgg, dong);
    for (const a of pending) result[a] = matchSupply(rows, Number(a));
  }
  return result;
}
