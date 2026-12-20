/** 'YYYYMM' */
export type YM = string;

/** 월별 [거래금액 합계(만원), 건수] */
export type Series = Record<YM, [sum: number, count: number]>;

/** 단지의 평형(전용면적) 하나 */
export interface AptType {
  /** 전용면적 ㎡ */
  area: number;
  /** 건축물대장 공급면적 ㎡. 대장을 못 찾으면 null */
  supply: number | null;
  /** 매매 */
  S: Series;
  /** 전세(월세 0인 전월세 거래) */
  J: Series;
}

export interface ComplexSummary {
  key: string;
  name: string;
  sido: string;
  sigungu: string;
  dong: string;
  /** 지번(예 '740'). 이름이 같은 단지를 구분하고 지번으로 찾을 때 쓴다 */
  jibun?: string;
  year: number | null;
  /** 건축물대장 총괄표제부(없으면 표제부 공동주택 합)나 K-apt 세대수. 못 찾았으면 없다 */
  households?: number;
  areas: number[];
  /** 합쳐진 원래 이름들(예 상계주공2(고층)·상계주공2(저층)). 이 이름으로도 검색된다 */
  aliases?: string[];
}

export interface Complex extends Omit<ComplexSummary, 'areas'> {
  types: AptType[];
  /** 시군구 종사자수(교재 직장 데이터). 교재에 없는 구면 없다 */
  workers?: { value: number; source: string };
  /** 부동산지인에서 받은 시군구 인구수와 연도별 입주물량(PART1 공급). 받지 못한 지역이면 없다 */
  supplyStats?: {
    /** 시군구 코드 5자리. 부동산지인 화면 링크에 쓴다 */
    code: string;
    population: number;
    /** 인구수가 몇 월 치 행정안전부 자료인지 'YYYYMM' */
    populationYm: string;
    /** 해('2027') → 입주량(세대). 분양 + 임대 */
    moveIns: Record<string, number>;
    /** 받은 날 'YYYY-MM-DD' */
    at: string;
  };
  /** 카카오 대중교통 길찾기로 잰 가장 빠른 경로(분). 아직 재지 않았으면 없다 */
  transit?: {
    gangnam?: number;
    yeouido?: number;
    cityHall?: number;
    /** 단지에서 직접 재지 않고 이 역에서 잰 시간에 걷는 시간·역에 들어가는 시간을 더한 추정값일 때 그 역 이름 */
    via?: string;
  };
}

/** meta.json. 보고서는 기준일만 있으면 돼서, 큰 검색 목록(index.json)과 따로 둔다 */
export interface DataMeta {
  /** 'YYYY-MM-DD' */
  updatedAt: string;
  sample?: boolean;
}

/** index.json. 기준일은 열려 있던 예전 화면이 읽을 수 있게 그대로 둔다 */
export interface DataIndex extends DataMeta {
  complexes: ComplexSummary[];
}
