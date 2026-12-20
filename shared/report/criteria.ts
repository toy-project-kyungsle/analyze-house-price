// 가이드의 등급 기준 문구(S·A·B·C 순서). 화면 기준표, 인쇄, 제출용 글이 모두 이걸 쓴다.
// 실제 등급 계산은 grades.ts에 있고, 여기 문구는 그 규칙을 사람 말로 옮긴 것이다.

export type Criteria = readonly [s: string, a: string, b: string, c: string];

export const CRITERIA = {
  job: ['30만 명 이상', '20만 명 이상', '10만 명 이상', '그 외'],
  transit: ['강남 30분 이내', '강남 1시간 이내\n또는 여의도·시청 30분 이내', '여의도·시청 1시간 이내', '그 외'],
  school: ['95% 이상', '90% 이상', '85% 이상', '그 외'],
  environment: ['백화점 2개 이상', '백화점 1개 이상', '대형마트 1개 이상', '그 외'],
  supply: ['0.5배 이하', '0.5배 초과\n~ 1배 이내', '1배 초과\n~ 2배 이내', '2배 초과'],
} as const satisfies Record<string, Criteria>;

/** 제출용 글 한 줄: 'S 30만 명 이상 / A 20만 명 이상 / B 10만 명 이상 / C 그 외' */
export function criteriaLine(c: Criteria): string {
  return (['S', 'A', 'B', 'C'] as const).map((g, i) => `${g} ${c[i]!.replace('\n', ' ')}`).join(' / ');
}
