// 단지 데이터(public/data)를 읽는다. 수집기가 만들어 둔 정적 JSON이라 한 번 받은 것은 다시 받지 않는다.

import { buildSearchIndex, search, type SearchRow } from '#shared/search';
import type { Complex, DataIndex, DataMeta } from '#shared/types';

let metaPromise: Promise<DataMeta> | null = null;
let indexPromise: Promise<{ data: DataIndex; rows: SearchRow[] }> | null = null;
const complexCache = new Map<string, Promise<Complex>>();

function dataUrl(path: string) {
  return `${useRuntimeConfig().app.baseURL}data/${path}`;
}

function loadIndex() {
  indexPromise ??= $fetch<DataIndex>(dataUrl('index.json')).then(
    (data) => ({ data, rows: buildSearchIndex(data.complexes) }),
    (e) => {
      indexPromise = null; // 실패하면 다음에 다시 받는다
      throw e;
    },
  );
  return indexPromise;
}

/** 데이터 기준일. 보고서가 검색 목록(수 MB)을 기다리지 않도록 작은 파일로 받는다 */
function loadMeta() {
  metaPromise ??= $fetch<DataMeta>(dataUrl('meta.json')).catch((e) => {
    metaPromise = null;
    throw e;
  });
  return metaPromise;
}

export function useAptData() {
  return {
    meta: loadMeta,

    async search(query: string) {
      const { rows } = await loadIndex();
      return search(rows, query);
    },

    complex(key: string): Promise<Complex> {
      let p = complexCache.get(key);
      if (!p) {
        p = $fetch<Complex>(dataUrl(`apt/${encodeURIComponent(key)}.json`));
        p.catch(() => complexCache.delete(key));
        complexCache.set(key, p);
      }
      return p;
    },
  };
}
