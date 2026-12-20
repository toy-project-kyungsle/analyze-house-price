// 수집 결과 저장소(data/). 시군구 하나에 파일 하나, 월 단위로 덮어쓴다.
// 다시 받은 달은 통째로 바뀌므로 몇 번을 돌려도 결과가 같다.
//
//   data/regions/<LAWD_CD>.json   단지 정보 + 월별·단지별·면적별 [합계, 건수]
//   data/supply.json              단지·전용면적별 공급면적(건축물대장)
//   data/households.json          단지별 세대수(건축물대장 총괄표제부)
//   data/transit.json             단지별 업무지구까지 대중교통 시간(카카오)
//   data/aptgin.json              시군구별 인구수·연도별 입주물량(부동산지인, 30일마다)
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

export interface HouseholdsEntry {
  /** 세대수. 찾지 못하면 null */
  v: number | null;
  at: string;
  /** 어디서 찾았나: K-apt 단지 정보 또는 건축물대장(지번 하나) */
  src?: 'kapt' | 'bld';
  /** K-apt로 마지막으로 찾아본 날 */
  kaptAt?: string;
}
export type HouseholdsStore = Record<string, HouseholdsEntry>;

export interface TransitEntry {
  /** 분. 경로를 못 찾은 곳은 null */
  gangnam: number | null;
  yeouido: number | null;
  cityHall: number | null;
  at: string;
  /** 가까운 역에서 잰 시간에 걷는 시간을 더한 추정값 */
  est?: boolean;
  /** 추정에 쓴 역 */
  via?: string;
  /** 'first'면 카카오 응답의 첫 경로(앱이 추천순 맨 위에 보여 주는 경로)로 잰 값. 없으면 예전 방식(가장 빠른 경로)이라 다시 잰다 */
  route?: 'first';
}
export type TransitStore = Record<string, TransitEntry>;

/** 시군구 하나의 공급 자료(부동산지인) */
export interface AptginEntry {
  /** 받은 날 'YYYY-MM-DD' */
  at: string;
  /** 인구수가 몇 월 치 행정안전부 자료인지 'YYYYMM' */
  populationYm: string;
  population: number;
  /** 해('2027') → 입주량(세대). 분양 + 임대 */
  moveIns: Record<string, number>;
}
/** 시군구 코드(5자리) → 공급 자료 */
export type AptginStore = Record<string, AptginEntry>;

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

  private loadJson<T>(name: string): T | Record<string, never> {
    const file = join(this.root, name);
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  }

  loadHouseholds(): HouseholdsStore {
    return this.loadJson<HouseholdsStore>('households.json');
  }

  saveHouseholds(s: HouseholdsStore) {
    writeFileSync(join(this.root, 'households.json'), JSON.stringify(s));
  }

  loadAptgin(): AptginStore {
    return this.loadJson<AptginStore>('aptgin.json');
  }

  saveAptgin(s: AptginStore) {
    writeFileSync(join(this.root, 'aptgin.json'), JSON.stringify(s));
  }

  loadTransit(): TransitStore {
    return this.loadJson<TransitStore>('transit.json');
  }

  saveTransit(s: TransitStore) {
    writeFileSync(join(this.root, 'transit.json'), JSON.stringify(s));
  }
}

/** 단지별 매매 건수(최근 데이터 전체). 건축물대장·길찾기를 거래 많은 단지부터 하려고 쓴다 */
export function tradesBySeq(store: RegionStore): Map<string, number> {
  const out = new Map<string, number>();
  for (const agg of Object.values(store.months.S)) {
    for (const [seq, byArea] of Object.entries(agg)) {
      for (const [, n] of Object.values(byArea)) out.set(seq, (out.get(seq) ?? 0) + n);
    }
  }
  return out;
}

export const hasData = (root: string) => existsSync(join(root, 'regions')) && readdirSync(join(root, 'regions')).length > 0;
