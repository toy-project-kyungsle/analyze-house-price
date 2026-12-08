// 수집할 시군구(LAWD_CD 5자리). 그룹 이름이나 코드 목록으로 고른다.
// 전국으로 넓힐 때는 여기에 그룹을 더하면 된다. 코드는 법정동코드 앞 5자리(www.code.go.kr).

export interface Region {
  code: string;
  sido: string;
  sigungu: string;
}

const SEOUL: [string, string][] = [
  ['11110', '종로구'], ['11140', '중구'], ['11170', '용산구'], ['11200', '성동구'], ['11215', '광진구'],
  ['11230', '동대문구'], ['11260', '중랑구'], ['11290', '성북구'], ['11305', '강북구'], ['11320', '도봉구'],
  ['11350', '노원구'], ['11380', '은평구'], ['11410', '서대문구'], ['11440', '마포구'], ['11470', '양천구'],
  ['11500', '강서구'], ['11530', '구로구'], ['11545', '금천구'], ['11560', '영등포구'], ['11590', '동작구'],
  ['11620', '관악구'], ['11650', '서초구'], ['11680', '강남구'], ['11710', '송파구'], ['11740', '강동구'],
];

export const REGIONS: Region[] = SEOUL.map(([code, sigungu]) => ({ code, sido: '서울', sigungu }));

const GROUPS: Record<string, string[]> = {
  seoul: SEOUL.map(([code]) => code),
};

export function regionOf(code: string): Region {
  return REGIONS.find((r) => r.code === code) ?? { code, sido: '', sigungu: code };
}

/** "seoul" · "11230,11440" · "seoul,41135" */
export function resolveRegions(arg: string): Region[] {
  const codes = arg
    .split(',')
    .map((s) => s.trim())
    .flatMap((s) => GROUPS[s] ?? (/^\d{5}$/.test(s) ? [s] : []));
  if (!codes.length) throw new Error(`지역을 알 수 없어요: ${arg} (그룹: ${Object.keys(GROUPS).join(', ')} 또는 5자리 코드)`);
  return [...new Set(codes)].map(regionOf);
}
