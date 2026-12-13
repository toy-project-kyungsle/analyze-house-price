import { describe, expect, test } from 'vitest';
import { chooseTable, lookupWorkers, pickParams, workersBySigungu, type KosisMeta } from './kosis';

describe('KOSIS 종사자수', () => {
  test('표 고르기: 시군구·종사자수가 있고 갈래가 덜 붙은 최신 표', () => {
    const t = chooseTable([
      { TBL_ID: 'A', TBL_NM: '시도·산업별 사업체수, 종사자수', END_PRD_DE: '2023' },
      { TBL_ID: 'B', TBL_NM: '시군구·산업·조직형태별 사업체수, 종사자수', END_PRD_DE: '2023' },
      { TBL_ID: 'C', TBL_NM: '시군구·산업별 사업체수, 종사자수', END_PRD_DE: '2022' },
      { TBL_ID: 'D', TBL_NM: '시군구·산업별 사업체수, 종사자수', END_PRD_DE: '2023' },
    ]);
    expect(t?.TBL_ID).toBe('D');
    expect(chooseTable([])).toBeNull();
  });

  test('조건: 종사자수 항목, 지역은 전부, 산업은 전체', () => {
    const meta: KosisMeta[] = [
      { OBJ_ID: 'ITEM', OBJ_NM: '항목', ITM_ID: 'T1', ITM_NM: '사업체수' },
      { OBJ_ID: 'ITEM', OBJ_NM: '항목', ITM_ID: 'T2', ITM_NM: '종사자수' },
      { OBJ_ID: 'A', OBJ_NM: '행정구역', OBJ_ID_SN: 1, ITM_ID: '00', ITM_NM: '전국' },
      { OBJ_ID: 'A', OBJ_NM: '행정구역', OBJ_ID_SN: 1, ITM_ID: '11', ITM_NM: '서울특별시' },
      { OBJ_ID: 'B', OBJ_NM: '산업', OBJ_ID_SN: 2, ITM_ID: 'X', ITM_NM: '농업' },
      { OBJ_ID: 'B', OBJ_NM: '산업', OBJ_ID_SN: 2, ITM_ID: '0', ITM_NM: '전체 산업' },
    ];
    expect(pickParams(meta)).toEqual({ itmId: 'T2', objL1: 'ALL', objL2: '0' });
  });

  test('시군구 표: 시 아래 구는 시 이름을 붙인다', () => {
    const row = (C1: string, C1_NM: string, DT: string) => ({ C1, C1_NM, DT, PRD_DE: '2023' });
    const { year, bySido } = workersBySigungu([
      row('00', '전국', '25,000,000'),
      row('11', '서울특별시', '5,000,000'),
      row('11060', '동대문구', '146,383'),
      row('31', '경기도', '6,000,000'),
      row('31010', '수원시', '500,000'),
      row('31011', '장안구', '80,000'),
      row('21', '부산광역시', '1,000,000'),
      row('21010', '중구', '50,000'),
    ]);
    expect(year).toBe('2023');
    expect(bySido['서울']).toEqual({ 동대문구: 146383 });
    expect(bySido['경기']).toEqual({ 수원시: 500000, '수원시 장안구': 80000 });
    expect(bySido['부산']).toBeUndefined();
    expect(lookupWorkers(bySido, '경기', '수원시 장안구')).toBe(80000);
    expect(lookupWorkers(bySido, '경기', '수원시 권선구')).toBe(500000);
    expect(lookupWorkers(bySido, '인천', '제물포구')).toBeUndefined();
  });
});
