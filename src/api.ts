// 데이터 접근. 정적 JSON(public/data)을 읽는다.
// 실데이터도 GitHub Actions가 같은 형식으로 만들어 두므로 화면 쪽은 바뀌지 않는다.

import { buildSearchIndex, search, type SearchRow } from './lib/search';
import type { Complex, DataIndex } from './lib/types';

const BASE = `${import.meta.env.BASE_URL}data/`;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}

let indexPromise: Promise<DataIndex> | null = null;
let searchIndex: SearchRow[] = [];

export function loadIndex(): Promise<DataIndex> {
  indexPromise ??= getJson<DataIndex>(`${BASE}index.json`).then((data) => {
    searchIndex = buildSearchIndex(data.complexes);
    return data;
  });
  return indexPromise;
}

export async function searchApt(q: string) {
  await loadIndex();
  return search(searchIndex, q);
}

const aptCache = new Map<string, Promise<Complex>>();

export function getApt(key: string): Promise<Complex> {
  let p = aptCache.get(key);
  if (!p) {
    p = getJson<Complex>(`${BASE}apt/${encodeURIComponent(key)}.json`);
    p.catch(() => aptCache.delete(key));
    aptCache.set(key, p);
  }
  return p;
}
