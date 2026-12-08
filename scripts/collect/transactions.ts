// 시군구 × 계약월 단위로 매매·전월세를 받아 단지·전용면적별로 묶는다.

import type { Client } from './client';
import { cleanName, hasFloorTag } from './names';
import type { ComplexMeta, Kind, MonthAgg, RegionStore } from './store';
import { parseItems, tagValue, type XmlItem } from './xml';

const PAGE = 1000; // 실거래가 API는 한 번에 1000건까지 준다

/**
 * 거르기 규칙 버전. 규칙을 바꾸면 올린다. 이전 규칙으로 받은 달은 수집기가 다시 받는다.
 *   1: 해제 거래 제외, 전세는 월세 0인 거래
 *   2: + 직거래 제외(같은 단지·평형·달 중개거래 대비 중앙값 88%, 43%가 85% 미만),
 *        전세 갱신계약 제외(신규 대비 중앙값 95%). 2021.06 전월세신고제 전에는 구분이 비어 있어 빈값은 둔다.
 */
export const RULE = 2;

export async function fetchMonth(client: Client, kind: Kind, lawd: string, ym: string): Promise<XmlItem[]> {
  const api = kind === 'S' ? 'trade' : 'rent';
  const out: XmlItem[] = [];
  for (let page = 1; ; page++) {
    const xml = await client.get(api, { LAWD_CD: lawd, DEAL_YMD: ym, numOfRows: String(PAGE), pageNo: String(page) });
    const items = parseItems(xml);
    out.push(...items);
    const total = Number(tagValue(xml, 'totalCount') ?? 0);
    if (!items.length || out.length >= total) return out;
  }
}

const num = (s: string | undefined) => Number((s ?? '').replace(/,/g, ''));
export const areaKey = (s: string | undefined) => {
  const a = Math.round(num(s) * 100) / 100;
  return a > 0 ? String(a) : null;
};

/** '101' · '101동' · '비젼 아파트 102' → '101동'. 못 읽으면 null */
export function normDong(s: string | undefined): string | null {
  const m = (s ?? '').match(/(\d+)\s*동?\s*$/);
  return m ? `${Number(m[1])}동` : null;
}

function touchMeta(store: RegionStore, it: XmlItem, kind: Kind, ym: string): ComplexMeta {
  const seq = it.aptSeq;
  const m = (store.complexes[seq] ??= { name: cleanName(it.aptNm ?? ''), umdNm: it.umdNm });
  // 과거 달을 나중에 채우기도 하고 매매·전세를 동시에 받기도 해서, 더 최근 거래일 때만 덮어쓴다.
  // 같은 달이면 매매를 믿는다. 법정동 코드·본번·부번은 매매 상세에만 있다.
  const newer = !m.lastYm || ym > m.lastYm || (ym === m.lastYm && kind === 'S');
  if (kind === 'S' && (newer || !m.umdCd)) {
    if (it.umdCd) m.umdCd = it.umdCd;
    if (it.bonbun) m.bonbun = it.bonbun;
    if (it.bubun) m.bubun = it.bubun;
    if (it.landCd) m.landCd = it.landCd;
  }
  if (newer) {
    if (it.aptNm) {
      m.name = cleanName(it.aptNm);
      m.rawName = it.aptNm;
      m.floorTag = hasFloorTag(it.aptNm) || undefined;
    }
    if (it.umdNm) m.umdNm = it.umdNm;
    if (it.jibun) m.jibun = it.jibun;
    if (it.buildYear) m.year = Number(it.buildYear);
    m.lastYm = ym;
  }
  return m;
}

/** 한 달치 응답을 저장소에 반영한다. 그 달은 통째로 바꾼다. */
export function applyMonth(store: RegionStore, kind: Kind, ym: string, items: XmlItem[]) {
  const agg: MonthAgg = {};
  for (const it of items) {
    const seq = it.aptSeq;
    const area = areaKey(it.excluUseAr);
    if (!seq || !area) continue;

    let amount: number;
    if (kind === 'S') {
      if (it.cdealType) continue; // 해제된 거래
      if (it.dealingGbn === '직거래') continue;
      amount = num(it.dealAmount);
    } else {
      if (num(it.monthlyRent) !== 0) continue; // 월세가 섞여 있다. 전세만 쓴다.
      if (it.contractType === '갱신') continue;
      amount = num(it.deposit);
    }
    if (!(amount > 0)) continue;

    const meta = touchMeta(store, it, kind, ym);
    if (kind === 'S') {
      const dong = normDong(it.aptDong);
      const list = ((meta.dongs ??= {})[area] ??= []);
      if (dong && !list.includes(dong) && list.length < 5) list.push(dong);
    }
    const cell = ((agg[seq] ??= {})[area] ??= [0, 0]);
    cell[0] += amount;
    cell[1] += 1;
  }
  store.months[kind][ym] = agg;
  store.fetched[kind][ym] = new Date().toISOString();
  ((store.rule ??= { S: {}, J: {} })[kind] ??= {})[ym] = RULE;
}
