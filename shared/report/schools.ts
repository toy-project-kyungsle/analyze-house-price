// 중학교 학업성취도 표(public/middle-schools.json)에서 보고서의 '가장 가까운 중학교'를 찾는다.
// 표는 남이 네이버 부동산에서 모아 정리한 것을 수도권만 옮겨 왔다(파일의 source·url·fetchedAt).
// 같은 이름이 여러 지역에 있어서(원당중 3곳) 이름만으로는 못 고르고, 단지에서 가까운 쪽을 고른다.

export interface SchoolsFile {
  source: string;
  url: string;
  fetchedAt: string;
  /** schools 한 줄의 열 이름. 열을 더하거나 옮겨도 이름으로 찾는다 */
  columns: string[];
  /** 예) ['동대문중', 64, 4.2, 37.57, 127.05]. 값이 없으면(신설 학교) null */
  schools: (string | number | null)[][];
}

export interface MiddleSchool {
  name: string;
  /** 학업성취도(%) */
  achievement: number | null;
  /** 특목고 진학률(%). 가이드 등급에는 쓰지 않고 참고로 보여 준다 */
  specialHigh: number | null;
  lat: number;
  lng: number;
}

interface Point {
  lat: number;
  lng: number;
}

/** 이름이 같은 학교를 이 거리 안에서만 찾는다(m). 더 멀면 다른 동네의 동명 학교다 */
const SAME_NAME_M = 3000;
/** 이름이 안 맞을 때, 카카오가 찾은 학교 자리에서 이 거리 안의 학교를 같은 학교로 본다(m) */
const SAME_PLACE_M = 150;

export function parseSchools(file: SchoolsFile): MiddleSchool[] {
  const [name, achievement, specialHigh, lat, lng] = ['학교명', '학업성취도', '특목고', '위도', '경도'].map((c) =>
    file.columns.indexOf(c),
  ) as [number, number, number, number, number];
  if (name < 0 || lat < 0 || lng < 0) throw new Error(`중학교 표의 열이 맞지 않아요: ${file.columns.join(', ')}`);
  const pct = (row: SchoolsFile['schools'][number], i: number) => (i >= 0 && typeof row[i] === 'number' ? row[i] : null);
  return file.schools.map((row) => ({
    name: String(row[name]),
    achievement: pct(row, achievement),
    specialHigh: pct(row, specialHigh),
    lat: Number(row[lat]),
    lng: Number(row[lng]),
  }));
}

/** 이름 비교용: '동대문중학교' → '동대문중', '○○여자중학교' → '○○여자중'. 표는 '중'으로, 카카오는 '중학교'로 끝난다 */
export function schoolKey(name: string): string {
  return name.replace(/\s+/g, '').replace(/학교$/, '');
}

function distanceM(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * 보고서의 학교 이름에 맞는 표의 학교.
 * - 단지 좌표(center)가 있으면: 이름이 같은 학교 중 단지에서 가장 가까운 곳(3km 안).
 *   이름이 안 맞으면 카카오가 찾은 학교 자리(place)에서 150m 안의 학교
 * - 단지 좌표가 없으면(카카오맵을 못 쓸 때): 이름이 같은 학교가 표에 하나뿐일 때만
 */
export function findSchool(
  schools: MiddleSchool[],
  name: string,
  center: Point | null,
  place?: Point | null,
): MiddleSchool | null {
  const key = schoolKey(name);
  if (!key) return null;
  const same = schools.filter((s) => schoolKey(s.name) === key);
  if (!center) return same.length === 1 ? same[0]! : null;

  const nearest = (list: MiddleSchool[], from: Point, within: number) =>
    list
      .map((s) => ({ s, m: distanceM(from, s) }))
      .filter((x) => x.m <= within)
      .sort((a, b) => a.m - b.m)[0]?.s ?? null;
  return nearest(same, center, SAME_NAME_M) ?? (place ? nearest(schools, place, SAME_PLACE_M) : null);
}
