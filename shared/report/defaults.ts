// 사람이 적지 않아도 채울 수 있는 칸의 기본값. 데이터(세대수·교통 시간)와 카카오맵(주변 시설)에서 온다.
//
// draft에는 사람이 적은 값만 두고, 화면과 등급은 withDefaults로 '빈 칸은 기본값'을 채운 보고서를 쓴다.
// 그래서 칸을 비우면 언제든 기본값으로 돌아가고, 열어 보기만 한 보고서는 저장되지 않는다.

import type { ReportDraft } from './draft';
import type { TransitMinutes } from './grades';

export interface ReportDefaults {
  households?: number;
  workers?: number;
  /** 분. 재지 못한 곳은 없다 */
  transit?: { [K in keyof TransitMinutes]?: number } & { via?: string };
  schoolName?: string;
  departmentStores?: string;
  marts?: string;
}

const orText = (typed: string, auto?: string) => (typed.trim() ? typed : (auto ?? typed));

/** draft의 빈 칸(null, 빈 글)을 기본값으로 채운 새 보고서. draft는 바꾸지 않는다 */
export function withDefaults(draft: ReportDraft, d: ReportDefaults): ReportDraft {
  const loc = draft.location;
  const t = loc.transit;
  return {
    ...draft,
    complex: { households: draft.complex.households ?? d.households ?? null },
    location: {
      ...loc,
      workers: loc.workers ?? d.workers ?? null,
      transit: {
        gangnam: t.gangnam ?? d.transit?.gangnam ?? null,
        yeouido: t.yeouido ?? d.transit?.yeouido ?? null,
        cityHall: t.cityHall ?? d.transit?.cityHall ?? null,
      },
      school: { ...loc.school, name: orText(loc.school.name, d.schoolName) },
      environment: {
        departmentStores: orText(loc.environment.departmentStores, d.departmentStores),
        marts: orText(loc.environment.marts, d.marts),
      },
    },
  };
}
