// 중학교 학업성취도 표(public/middle-schools.json, 50KB쯤)를 보고서를 열 때 한 번 받는다.
// 못 받으면 학업성취도 칸만 손으로 채우는 예전 그대로다.

import { parseSchools, type MiddleSchool, type SchoolsFile } from '#shared/report/schools';

export interface SchoolTable {
  source: string;
  fetchedAt: string;
  schools: MiddleSchool[];
}

let promise: Promise<SchoolTable | null> | null = null;

function load(): Promise<SchoolTable | null> {
  promise ??= $fetch<SchoolsFile>(`${useRuntimeConfig().app.baseURL}middle-schools.json`).then(
    (f) => ({ source: f.source, fetchedAt: f.fetchedAt, schools: parseSchools(f) }),
    (e) => {
      promise = null; // 다음에 열 때 다시 받는다
      console.warn('중학교 학업성취도 표를 받지 못했어요', e);
      return null;
    },
  );
  return promise;
}

export function useSchools(): Readonly<Ref<SchoolTable | null>> {
  const table = shallowRef<SchoolTable | null>(null);
  void load().then((t) => (table.value = t));
  return table;
}
