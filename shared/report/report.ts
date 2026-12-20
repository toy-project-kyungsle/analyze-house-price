// 단지 데이터 + 사용자 입력 → 화면과 제출용 글이 함께 쓰는 보고서 값.
// 계산은 전부 여기서 끝내고, 화면은 이 값을 보여 주고 입력을 draft에 돌려주기만 한다.

import { areaInfo, complexRatio } from '../area';
import { analyze, busiestType, type Analysis } from '../market';
import type { AptType, Complex, YM } from '../types';
import type { ReportDraft } from './draft';
import { splitNames } from './draft';
import { environmentGrade, jobGrade, schoolGrade, supplyGrade, transitGrade, type Grade } from './grades';
import { pricePoints, scenarioReturns, type PricePoints, type ScenarioReturn } from './prices';
import { analyzeSupply, defaultSupplyStart, type SupplyView } from './supply';

export interface LocationGrades {
  job: Grade | null;
  transit: Grade | null;
  school: Grade | null;
  /** 백화점·대형마트 칸이 둘 다 비어 있으면 null. 없으면 '없음'이라고 쓰면 C */
  environment: Grade | null;
  /** 인구수와 3년 입주량이 모두 있어야 매긴다 */
  supply: Grade | null;
}

export interface ReportView {
  title: string;
  complex: Complex;
  type: AptType;
  /** '34평' · '약 34평' · '33~36평' */
  areaLabel: string;
  analysis: Analysis;
  points: PricePoints;
  returns: ScenarioReturn[];
  grades: LocationGrades;
  departmentStores: string[];
  marts: string[];
  supply: SupplyView;
}

/** '답십리동 래미안위브 아파트 수익률 분석 보고서' */
export function reportTitle(complex: Pick<Complex, 'dong' | 'name'>): string {
  return `${complex.dong} ${complex.name} 아파트 수익률 분석 보고서`;
}

/** 오늘이 속한 달('YYYYMM'). 데이터 기준일을 받지 못했을 때만 쓴다 */
const thisYm = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** 고른 평형. 없거나 데이터에 없는 평형이면 매매가 가장 많은 평형 */
export function selectedType(complex: Complex, area: string | null): AptType {
  return complex.types.find((t) => String(t.area) === area) ?? busiestType(complex.types)!;
}

export function buildReport(complex: Complex, draft: ReportDraft, nowYm?: YM): ReportView {
  const type = selectedType(complex, draft.returns.area);
  const analysis = analyze(type, { picks: draft.returns.picks, nowYm });
  const points = pricePoints(analysis, draft.returns.prices);
  const { location } = draft;
  const departmentStores = splitNames(location.environment.departmentStores);
  const marts = splitNames(location.environment.marts);
  const { population, startYear, moveIns } = location.supply;
  const supply = analyzeSupply(population, moveIns, startYear ?? defaultSupplyStart(nowYm ?? thisYm()));

  return {
    title: reportTitle(complex),
    complex,
    type,
    areaLabel: areaInfo(type.area, type.supply, complexRatio(complex.types)).label,
    analysis,
    points,
    returns: scenarioReturns(points, draft.returns.prices, draft.returns.loan),
    grades: {
      job: jobGrade(location.workers),
      transit: transitGrade(location.transit),
      school: schoolGrade(location.school.achievement),
      environment:
        location.environment.departmentStores.trim() || location.environment.marts.trim()
          ? environmentGrade({ departmentStores: departmentStores.length, marts: marts.length })
          : null,
      supply: supplyGrade(supply.ratio),
    },
    departmentStores,
    marts,
    supply,
  };
}
