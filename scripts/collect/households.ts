// 건축물대장으로 단지 세대수를 찾는다.
//   1. 총괄표제부(대지 하나에 건물이 여럿인 단지의 요약)의 세대수
//   2. 총괄표제부가 없으면(건물이 하나뿐인 단지 등) 표제부에서 공동주택 건물의 세대수를 더한다
// 지번(대지)마다 찾으므로, 지번이 여럿으로 나뉜 단지는 일부만 셀 수 있다.

import type { Client } from './client';
import type { ComplexMeta } from './store';

const RECAP = 'BldRgstHubService/getBrRecapTitleInfo';
const TITLE = 'BldRgstHubService/getBrTitleInfo';

export interface TitleRow {
  mainPurpsCdNm?: string;
  hhldCnt?: number | string;
}

const count = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** 응답 JSON의 item 목록. 하나면 객체, 없으면 빈 문자열로 와서 배열로 맞춘다. K-apt는 items가 바로 배열이다 */
export function itemsOf<T>(body: string): T[] {
  const items = JSON.parse(body)?.response?.body?.items;
  if (Array.isArray(items)) return items;
  const item = items && typeof items === 'object' ? items.item : null;
  return Array.isArray(item) ? item : item ? [item] : [];
}

/** 총괄표제부 세대수 합. 없으면 null */
export function recapHouseholds(rows: TitleRow[]): number | null {
  const sum = rows.reduce((s, r) => s + count(r.hhldCnt), 0);
  return sum > 0 ? sum : null;
}

/** 표제부에서 공동주택(아파트) 건물의 세대수 합. 상가·부대시설 건물은 뺀다 */
export function titleHouseholds(rows: TitleRow[]): number | null {
  const sum = rows
    .filter((r) => /공동주택|아파트/.test(r.mainPurpsCdNm ?? ''))
    .reduce((s, r) => s + count(r.hhldCnt), 0);
  return sum > 0 ? sum : null;
}

/** 대지 하나의 건축물대장 조회 조건. 법정동 코드나 본번이 없으면 조회할 수 없다 */
export function lotParams(sgg: string, meta: ComplexMeta): Record<string, string> | null {
  if (!meta.umdCd || !meta.bonbun) return null;
  return {
    sigunguCd: sgg,
    bjdongCd: meta.umdCd,
    platGbCd: meta.landCd === '2' ? '1' : '0', // 실거래 landCd 1 대지 · 2 산 → 대장 0 대지 · 1 산
    bun: meta.bonbun.padStart(4, '0'),
    ji: (meta.bubun ?? '').padStart(4, '0'),
    numOfRows: '100',
    pageNo: '1',
    _type: 'json',
  };
}

export async function lookupHouseholds(client: Client, sgg: string, meta: ComplexMeta): Promise<number | null> {
  const params = lotParams(sgg, meta);
  if (!params) return null;
  const recap = recapHouseholds(itemsOf<TitleRow>(await client.get('bld', params, RECAP)));
  if (recap !== null) return recap;
  return titleHouseholds(itemsOf<TitleRow>(await client.get('bld', params, TITLE)));
}
