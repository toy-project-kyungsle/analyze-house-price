// 보고서에 사용자가 적는 값. 단지마다 하나씩 브라우저에 저장해 1~3주차에 이어 쓴다.
// 실거래가에서 바로 나오는 값(연식, 시세 등)은 여기 두지 않고 그때그때 계산한다.
// 여기에는 사람이 입력했거나 고친 값만 둔다.

import { DEFAULT_LOAN_LIMIT, DEFAULT_LTV, type Picks } from '../market';
import { isYm } from '../month';
import type { TransitMinutes } from './grades';

export type Ox = 'O' | 'X' | null;
export type PointKey = 'peak' | 'trough' | 'current';
export type CheckKey = 'value' | 'liquidity' | 'returns' | 'principal' | 'risk';

/** 실거래 평균 대신 쓸 값(만원). 비어 있으면 실거래 평균을 쓴다 */
export interface PriceOverride {
  sale?: number;
  jeonse?: number;
  /** 내집마련 대출 계산에 쓰는 KB시세. 비어 있으면 매매가로 대신한다 */
  kb?: number;
}

export interface Loan {
  /** 0~1 */
  ltv: number;
  /** 만원 */
  limit: number;
}

export interface ReportDraft {
  version: typeof DRAFT_VERSION;
  complex: {
    households: number | null;
  };
  location: {
    /** 구 종사자수(명) */
    workers: number | null;
    transit: TransitMinutes;
    school: { name: string; achievement: number | null };
    /** 쉼표로 나눈 이름 목록. 개수로 등급을 매긴다 */
    environment: { departmentStores: string; marts: string };
    supply: {
      /** 시군구 인구수(명) */
      population: number | null;
      /** 3년을 세기 시작할 해. 비어 있으면 데이터 기준일로 정한다(supply.ts defaultSupplyStart) */
      startYear: number | null;
      /** 해('2027') → 입주량(세대). 해로 두어서 시작 해를 바꿔도 겹치는 해의 값은 남는다 */
      moveIns: Record<string, number | null>;
    };
    opinion: string;
    reflection: string;
  };
  returns: {
    /** 고른 평형(전용면적). 비어 있으면 매매가 가장 많은 평형 */
    area: string | null;
    picks: Picks;
    prices: Partial<Record<PointKey, PriceOverride>>;
    loan: Loan;
    reflection: string;
  };
  conclusion: {
    checks: Record<CheckKey, Ox>;
    /** 항목마다 O/X를 고른 이유 한 줄 */
    notes: Record<CheckKey, string>;
    decision: string;
  };
}

export const DRAFT_VERSION = 1;

export function emptyDraft(): ReportDraft {
  return {
    version: DRAFT_VERSION,
    complex: { households: null },
    location: {
      workers: null,
      transit: { gangnam: null, yeouido: null, cityHall: null },
      school: { name: '', achievement: null },
      environment: { departmentStores: '', marts: '' },
      supply: { population: null, startYear: null, moveIns: {} },
      opinion: '',
      reflection: '',
    },
    returns: {
      area: null,
      picks: {},
      prices: {},
      loan: { ltv: DEFAULT_LTV, limit: DEFAULT_LOAN_LIMIT },
      reflection: '',
    },
    conclusion: {
      checks: { value: null, liquidity: null, returns: null, principal: null, risk: null },
      notes: { value: '', liquidity: '', returns: '', principal: '', risk: '' },
      decision: '',
    },
  };
}

// ── 저장된 값 되살리기 ──
// 브라우저 저장소의 값은 예전 버전이 썼거나 손으로 고쳤을 수 있다. 칸마다 타입을 확인하고, 틀리면 기본값을 쓴다.

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ox = (v: unknown): Ox => (v === 'O' || v === 'X' ? v : null);
const isYear = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 2000 && (v as number) <= 2100;
const ym = (v: unknown) => (isYm(typeof v === 'string' ? v : null) ? (v as string) : undefined);

function restorePrice(v: unknown): PriceOverride {
  const o = obj(v);
  const out: PriceOverride = {};
  for (const k of ['sale', 'jeonse', 'kb'] as const) {
    const n = numOrNull(o[k]);
    if (n !== null) out[k] = n;
  }
  return out;
}

/** 저장소에서 읽은 값을 보고서 입력으로 되살린다. 버전이 다르거나 깨졌으면 빈 보고서 */
export function restoreDraft(saved: unknown): ReportDraft {
  const root = obj(saved);
  const base = emptyDraft();
  if (root.version !== DRAFT_VERSION) return base;

  const complex = obj(root.complex);
  const location = obj(root.location);
  const transit = obj(location.transit);
  const school = obj(location.school);
  const environment = obj(location.environment);
  const supply = obj(location.supply);
  const returns = obj(root.returns);
  const picks = obj(returns.picks);
  const prices = obj(returns.prices);
  const loan = obj(returns.loan);
  const conclusion = obj(root.conclusion);
  const checks = obj(conclusion.checks);
  const notes = obj(conclusion.notes);

  return {
    version: DRAFT_VERSION,
    complex: { households: numOrNull(complex.households) },
    location: {
      workers: numOrNull(location.workers),
      transit: {
        gangnam: numOrNull(transit.gangnam),
        yeouido: numOrNull(transit.yeouido),
        cityHall: numOrNull(transit.cityHall),
      },
      school: { name: str(school.name), achievement: numOrNull(school.achievement) },
      environment: { departmentStores: str(environment.departmentStores), marts: str(environment.marts) },
      supply: {
        population: numOrNull(supply.population),
        startYear: isYear(supply.startYear) ? supply.startYear : null,
        moveIns: Object.fromEntries(
          Object.entries(obj(supply.moveIns)).flatMap(([y, v]) => (isYear(Number(y)) && numOrNull(v) !== null ? [[y, v as number]] : [])),
        ),
      },
      opinion: str(location.opinion),
      reflection: str(location.reflection),
    },
    returns: {
      area: typeof returns.area === 'string' ? returns.area : null,
      picks: Object.fromEntries((['peak', 'trough'] as const).flatMap((k) => (ym(picks[k]) ? [[k, picks[k]]] : []))),
      prices: Object.fromEntries(
        (['peak', 'trough', 'current'] as const).flatMap((k) => (k in prices ? [[k, restorePrice(prices[k])]] : [])),
      ),
      loan: {
        ltv: numOrNull(loan.ltv) ?? base.returns.loan.ltv,
        limit: numOrNull(loan.limit) ?? base.returns.loan.limit,
      },
      reflection: str(returns.reflection),
    },
    conclusion: {
      checks: {
        value: ox(checks.value),
        liquidity: ox(checks.liquidity),
        returns: ox(checks.returns),
        principal: ox(checks.principal),
        risk: ox(checks.risk),
      },
      notes: {
        value: str(notes.value),
        liquidity: str(notes.liquidity),
        returns: str(notes.returns),
        principal: str(notes.principal),
        risk: str(notes.risk),
      },
      decision: str(conclusion.decision),
    },
  };
}

/** 시점을 직접 고른다. 그 시점에 고쳐 둔 가격은 다른 달의 것이 되므로 버린다 */
export function withPick(draft: ReportDraft, kind: 'peak' | 'trough', ym: string): ReportDraft {
  const prices = { ...draft.returns.prices };
  delete prices[kind];
  return { ...draft, returns: { ...draft.returns, picks: { ...draft.returns.picks, [kind]: ym }, prices } };
}

/** 직접 고른 시점을 모두 버리고 자동으로 찾은 시점으로 돌아간다 */
export function withoutPicks(draft: ReportDraft): ReportDraft {
  const prices = { ...draft.returns.prices };
  for (const k of Object.keys(draft.returns.picks) as ('peak' | 'trough')[]) delete prices[k];
  return { ...draft, returns: { ...draft.returns, picks: {}, prices } };
}

/** 시세 한 칸을 고친다. undefined면 실거래 평균으로 되돌리고, 그 시점에 고친 칸이 없어지면 시점째 지운다 */
export function withPrice(
  draft: ReportDraft,
  key: PointKey,
  field: keyof PriceOverride,
  value: number | undefined,
): ReportDraft {
  const point: PriceOverride = { ...draft.returns.prices[key] };
  if (value === undefined) delete point[field];
  else point[field] = value;
  const prices = { ...draft.returns.prices, [key]: point };
  if (Object.keys(point).length === 0) delete prices[key];
  return { ...draft, returns: { ...draft.returns, prices } };
}

/** 평형을 바꾸면 그 평형에 묶인 시점·가격 수정은 버린다. 대출 조건과 글은 둔다 */
export function withArea(draft: ReportDraft, area: string): ReportDraft {
  if (draft.returns.area === area) return draft;
  return { ...draft, returns: { ...draft.returns, area, picks: {}, prices: {} } };
}

const NONE = /^(없음|없다|-|x)$/i;

/**
 * '롯데백화점 청량리점, 롯데마트' → ['롯데백화점 청량리점', '롯데마트']. 쉼표·가운뎃점·줄바꿈으로 나눈다.
 * '없음'은 '찾아봤는데 없다'는 뜻이라 개수에 넣지 않는다.
 */
export function splitNames(text: string): string[] {
  return text
    .split(/[,·\n]/)
    .map((s) => s.trim())
    .filter((s) => s && !NONE.test(s));
}
