// 단지 데이터(public/data)를 읽는다. 수집기가 만들어 둔 정적 JSON이라 한 번 받은 것은 다시 받지 않는다.

import { buildSearchIndex, search, type SearchRow } from '#shared/search';
import type { Complex, DataIndex } from '#shared/types';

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

export function useAptData() {
  return {
    /** 검색 목록. updatedAt(데이터 기준일)도 여기 있다 */
    index: () => loadIndex().then((x) => x.data),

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
