// KOSIS 응답을 다루는 순수 함수. 네트워크 없이 테스트한다.

export interface KosisTable {
  TBL_ID: string;
  TBL_NM: string;
  STAT_NM?: string;
  /** 마지막 자료 시점 '2023' */
  END_PRD_DE?: string;
}

export interface KosisMeta {
  OBJ_ID: string;
  OBJ_NM: string;
  OBJ_ID_SN?: string | number;
  ITM_ID: string;
  ITM_NM: string;
  UP_ITM_ID?: string | null;
}

/** 자료 한 줄. 분류는 C1·C2…, 이름은 C1_NM·C2_NM… */
export type KosisRow = Record<string, string | undefined> & { DT?: string; PRD_DE?: string };

// 산업만 나눈 표가 필요하다. 조직형태·규모·성별처럼 한 갈래가 더 붙은 표는 피한다
const EXTRA_SPLIT = /조직형태|종사자규모|성별|지위|매출|사업체구분|대표자|창업/;

/** 검색 결과에서 '시군구 × 산업 → 종사자수' 표. 새 자료가 있는 표, 이름이 짧은 표를 먼저 */
export function chooseTable(tables: KosisTable[]): KosisTable | null {
  return (
    tables
      .filter((t) => t.TBL_NM.includes('시군구') && t.TBL_NM.includes('종사자수'))
      .filter((t) => !t.STAT_NM || t.STAT_NM.includes('사업체조사'))
      .sort(
        (a, b) =>
          Number(EXTRA_SPLIT.test(a.TBL_NM)) - Number(EXTRA_SPLIT.test(b.TBL_NM)) ||
          (b.END_PRD_DE ?? '').localeCompare(a.END_PRD_DE ?? '') ||
          a.TBL_NM.length - b.TBL_NM.length,
      )[0] ?? null
  );
}

const TOTAL = /^(전체|계|합계|총계|전산업|전 산업|소계)/;

/**
 * 표 구성(meta)에서 부를 조건. 항목은 종사자수, 지역은 전부, 나머지 분류(산업 등)는 '전체' 하나.
 * 결과: { itmId, objL1, objL2, ... }
 */
export function pickParams(meta: KosisMeta[]): Record<string, string> {
  const items = meta.filter((m) => m.OBJ_ID === 'ITEM');
  const worker = items.find((m) => m.ITM_NM.trim() === '종사자수') ?? items.find((m) => m.ITM_NM.includes('종사자'));
  if (!worker) throw new Error(`종사자수 항목이 없어요: ${items.map((m) => m.ITM_NM).join(', ')}`);

  const order: string[] = [];
  for (const m of meta) if (m.OBJ_ID !== 'ITEM' && !order.includes(m.OBJ_ID)) order.push(m.OBJ_ID);
  const sn = (id: string) => Number(meta.find((m) => m.OBJ_ID === id)?.OBJ_ID_SN ?? 0);
  order.sort((a, b) => sn(a) - sn(b));

  const params: Record<string, string> = { itmId: worker.ITM_ID };
  order.forEach((id, i) => {
    const values = meta.filter((m) => m.OBJ_ID === id);
    const isRegion = values.some((m) => m.ITM_NM.includes('서울특별시'));
    const total = values.find((m) => TOTAL.test(m.ITM_NM.trim())) ?? values.find((m) => !m.UP_ITM_ID) ?? values[0];
    params[`objL${i + 1}`] = isRegion ? 'ALL' : (total?.ITM_ID ?? 'ALL');
  });
  return params;
}

const SIDO: Record<string, string> = { 서울특별시: '서울', 인천광역시: '인천', 경기도: '경기' };

/**
 * 자료에서 수도권 시군구별 종사자수. 지역 코드는 위 단계 코드로 시작하므로(11 → 11060),
 * 시 아래 구는 '수원시 장안구'처럼 시 이름을 붙여 보고서 데이터의 이름과 맞춘다.
 */
export function workersBySigungu(rows: KosisRow[]): { year: string; bySido: Record<string, Record<string, number>> } {
  const col = ['C1', 'C2', 'C3', 'C4'].find((c) => rows.some((r) => r[`${c}_NM`]?.trim() === '서울특별시'));
  if (!col) throw new Error('지역 분류를 찾지 못했어요');

  const regions = new Map<string, { name: string; value: number }>();
  for (const r of rows) {
    const code = r[col]?.trim();
    const name = r[`${col}_NM`]?.trim();
    const value = Number(String(r.DT ?? '').replace(/,/g, ''));
    if (code && name && Number.isFinite(value)) regions.set(code, { name, value });
  }

  const bySido: Record<string, Record<string, number>> = {};
  const codes = [...regions.keys()];
  const parentOf = (code: string) =>
    codes.filter((c) => c !== code && code.startsWith(c)).sort((a, b) => b.length - a.length)[0];

  // 자료는 위계 순서(시 → 그 시의 구)로 온다. 코드로 시를 알 수 없을 때는 바로 앞의 시를 부모로 본다
  let lastCity: string | null = null;
  for (const [code, { name, value }] of regions) {
    const parent = parentOf(code);
    if (!parent) continue;
    const parentName = regions.get(parent)!.name;
    const grand = parentOf(parent);
    let sido = SIDO[parentName];
    let full = name;
    if (!sido && grand && SIDO[regions.get(grand)!.name]) {
      sido = SIDO[regions.get(grand)!.name];
      full = `${parentName} ${name}`; // 코드로 시 아래 구임을 안다
    } else if (sido && name.endsWith('시')) {
      lastCity = name;
    } else if (sido === '경기' && name.endsWith('구') && lastCity) {
      full = `${lastCity} ${name}`; // 경기도의 구는 모두 시 아래에 있다
    }
    if (sido) (bySido[sido] ??= {})[full] = value;
  }
  return { year: rows.find((r) => r.PRD_DE)?.PRD_DE ?? '', bySido };
}

/** 보고서 단지의 시군구 이름으로 찾는다. '부천시 원미구'처럼 통계에 구가 없으면 시('부천시')로 */
export function lookupWorkers(
  bySido: Record<string, Record<string, number>>,
  sido: string,
  sigungu: string,
): number | undefined {
  const table = bySido[sido];
  if (!table) return undefined;
  return table[sigungu] ?? table[sigungu.split(' ')[0]!];
}
