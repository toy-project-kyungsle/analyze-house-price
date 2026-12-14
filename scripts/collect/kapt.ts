// K-apt(공동주택관리정보시스템)로 단지 세대수를 찾는다. 건축물대장은 지번 하나만 세서 여러 지번에 걸친
// 큰 단지(상계주공1 등)를 적게 센다. K-apt는 단지 단위로 세대수를 준다.
//   1. 법정동마다 K-apt 단지 목록(코드·이름)을 받는다
//   2. 이름으로 우리 단지와 짝짓는다
//   3. 짝지은 단지의 기본 정보에서 세대수(kaptdaCnt)를 받는다
// 의무관리 대상(대략 150세대 이상) 단지만 K-apt에 있어서, 작은 단지는 건축물대장 값을 그대로 쓴다.

import type { Client } from './client';
import { itemsOf } from './households';

export interface KaptListItem {
  kaptCode: string;
  kaptName: string;
}

/** 이름 비교용: 공백·괄호·'아파트'·'단지'·'제' 접두를 뗀다. '상계주공1(고층)' → '상계주공1', '상계주공1단지' → '상계주공1' */
export function normName(name: string): string {
  return name
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/\s+/g, '')
    .replace(/아파트$/, '')
    .replace(/(\d+)차/g, '$1')
    .replace(/단지$/, '')
    .replace(/제(\d)/g, '$1')
    .toLowerCase();
}

/**
 * 우리 단지 이름에 맞는 K-apt 단지. 이름이 같으면 그것, 아니면 한쪽이 다른 쪽을 품고 그런 후보가 하나뿐일 때.
 * 품는 쪽 바로 뒤가 숫자면 다른 단지다('상계주공1' ⊂ '상계주공10').
 */
export function matchKapt(ours: string, list: KaptListItem[]): KaptListItem | null {
  const a = normName(ours);
  if (!a) return null;
  const exact = list.filter((k) => normName(k.kaptName) === a);
  if (exact.length === 1) return exact[0]!;
  if (exact.length > 1) {
    // '답십리대우'와 '답십리대우아파트(임대)'처럼 임대동이 따로 올라 있으면 분양 쪽을 쓴다
    const owned = exact.filter((k) => !k.kaptName.includes('임대'));
    return owned.length === 1 ? owned[0]! : null;
  }
  const contains = (long: string, short: string) => {
    const i = long.indexOf(short);
    return i >= 0 && !/\d/.test(long[i + short.length] ?? '') && !/\d/.test(long[i - 1] ?? '');
  };
  const loose = list.filter((k) => {
    const b = normName(k.kaptName);
    return b.length >= 2 && (contains(b, a) || contains(a, b));
  });
  return loose.length === 1 ? loose[0]! : null;
}

/** 법정동(시군구 5자리 + 법정동 5자리)의 K-apt 단지 목록 */
export async function kaptList(client: Client, bjdCode: string): Promise<KaptListItem[]> {
  const out: KaptListItem[] = [];
  for (let page = 1; page <= 10; page++) {
    const body = await client.get('kaptList', { bjdCode, pageNo: String(page), numOfRows: '500', _type: 'json' });
    const items = itemsOf<KaptListItem>(body);
    out.push(...items.map((i) => ({ kaptCode: i.kaptCode, kaptName: i.kaptName })));
    if (items.length < 500) break;
  }
  return out;
}

/** K-apt 단지의 세대수. 없으면 null */
export async function kaptHouseholds(client: Client, kaptCode: string): Promise<number | null> {
  const body = await client.get('kaptInfo', { kaptCode, _type: 'json' });
  const item = JSON.parse(body)?.response?.body?.item ?? itemsOf<Record<string, unknown>>(body)[0];
  const n = Number(item?.kaptdaCnt ?? item?.hoCnt);
  return Number.isFinite(n) && n > 0 ? n : null;
}
