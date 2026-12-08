// 수집 결과 저장소(data/). 시군구 하나에 파일 하나, 월 단위로 덮어쓴다.
// 다시 받은 달은 통째로 바뀌므로 몇 번을 돌려도 결과가 같다.
//
//   data/regions/<LAWD_CD>.json   단지 정보 + 월별·단지별·면적별 [합계, 건수]
//   data/supply.json              단지·전용면적별 공급면적(건축물대장)
//   data/usage.json               오늘 API별 호출 수

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Kind = 'S' | 'J';
/** 단지 → 전용면적('84.97') → [합계(만원), 건수] */
export type MonthAgg = Record<string, Record<string, [number, number]>>;

export interface ComplexMeta {
  /** 고층/저층을 뺀 이름(names.ts cleanName) */
  name: string;
  /** API가 준 원래 이름 */
  rawName?: string;
  /** 원래 이름에 고층/저층이 붙어 있었는지. 같은 이름의 짝과 무조건 합친다 */
  floorTag?: boolean;
  umdNm: string;
  /** 법정동 코드 뒤 5자리. 매매 상세에만 있어서 전세로만 알게 된 단지는 비어 있다 */
  umdCd?: string;
  jibun?: string;
  bonbun?: string;
  bubun?: string;
  landCd?: string;
  year?: number;
  /** 이름·지번을 마지막으로 반영한 거래의 달. 이보다 오래된 거래로는 덮어쓰지 않는다 */
  lastYm?: string;
  /** 전용면적별로 거래가 있었던 동(건축물대장 조회용, 최대 5개) */
  dongs?: Record<string, string[]>;
}

export interface RegionStore {
  code: string;
  complexes: Record<string, ComplexMeta>;
  months: Record<Kind, Record<string, MonthAgg>>;
  /** 달별로 마지막으로 받은 시각(ISO) */
  fetched: Record<Kind, Record<string, string>>;
  /** 달별로 어떤 거르기 규칙(RULE)으로 받았는지. 없으면 1 */
  rule?: Record<Kind, Record<string, number>>;
}

export interface SupplyEntry {
  /** 공급면적 ㎡. 찾지 못하면 null */
  v: number | null;
  /** 조회한 날 'YYYY-MM-DD' */
  at: string;
}
export type SupplyStore = Record<string, Record<string, SupplyEntry>>;

export class DataDir {
  constructor(readonly root: string) {
    mkdirSync(join(root, 'regions'), { recursive: true });
  }

  get usageFile() {
    return join(this.root, 'usage.json');
  }

  regionCodes(): string[] {
    return readdirSync(join(this.root, 'regions'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5));
  }

  loadRegion(code: string): RegionStore {
    const file = join(this.root, 'regions', `${code}.json`);
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
    return { code, complexes: {}, months: { S: {}, J: {} }, fetched: { S: {}, J: {} }, rule: { S: {}, J: {} } };
  }

  saveRegion(store: RegionStore) {
    writeFileSync(join(this.root, 'regions', `${store.code}.json`), JSON.stringify(store));
  }

  loadSupply(): SupplyStore {
    const file = join(this.root, 'supply.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  }

  saveSupply(s: SupplyStore) {
    writeFileSync(join(this.root, 'supply.json'), JSON.stringify(s));
  }
}

export const hasData = (root: string) => existsSync(join(root, 'regions')) && readdirSync(join(root, 'regions')).length > 0;
