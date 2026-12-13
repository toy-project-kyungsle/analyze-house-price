// 단지 검색. 단지명·시군구·동을 띄어쓰기 단위로 모두 포함해야 걸리고, 초성(ㄷㅅㄹ)으로도 찾을 수 있다.

import type { ComplexSummary } from './types';

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

export function choseong(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
export const isChoseong = (s: string) => /^[ㄱ-ㅎ]+$/.test(s);

export interface SearchRow {
  item: ComplexSummary;
  name: string;
  cho: string;
  hay: string;
}

export function buildSearchIndex(complexes: ComplexSummary[]): SearchRow[] {
  return complexes.map((c) => {
    const name = norm(c.name);
    const aliases = norm((c.aliases ?? []).join(''));
    return { item: c, name, cho: choseong(name), hay: name + aliases + norm(`${c.sido}${c.sigungu}${c.dong}${c.jibun ?? ''}`) };
  });
}

export const MIN_QUERY = 2;
export const MAX_RESULTS = 40;

export function search(index: SearchRow[], query: string, limit = MAX_RESULTS) {
  const tokens = query.split(/\s+/).map(norm).filter(Boolean);
  if (norm(query).length < MIN_QUERY) return { total: 0, items: [] as ComplexSummary[] };

  const hits: { score: number; row: SearchRow }[] = [];
  for (const row of index) {
    let score = 0;
    let ok = true;
    for (const t of tokens) {
      if (row.name.startsWith(t)) score += 0;
      else if (row.name.includes(t)) score += 1;
      else if (isChoseong(t) && row.cho.includes(t)) score += 1;
      else if (row.hay.includes(t)) score += 2;
      else {
        ok = false;
        break;
      }
    }
    if (ok) hits.push({ score, row });
  }
  hits.sort((a, b) => a.score - b.score || a.row.name.localeCompare(b.row.name, 'ko'));
  return { total: hits.length, items: hits.slice(0, limit).map((h) => h.row.item) };
}
