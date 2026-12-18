import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { emptyDraft } from './draft';
import { withDefaults } from './defaults';
import { findSchool, parseSchools, schoolKey, type MiddleSchool, type SchoolsFile } from './schools';

const s = (name: string, achievement: number | null, lat: number, lng: number): MiddleSchool => ({
  name, achievement, specialHigh: null, lat, lng,
});
// 원당중은 고양·인천 서구에 같은 이름이 있다
const schools = [
  s('동대문중', 64, 37.5741, 127.0563),
  s('원당중', 70, 37.6556, 126.8327), // 고양
  s('원당중', 80, 37.5933, 126.6567), // 인천 서구
  s('신설중', null, 37.5, 127.0),
];
const dongdaemun = { lat: 37.5745, lng: 127.0571 }; // 동대문중 근처 단지

describe('중학교 학업성취도 찾기', () => {
  test('카카오 이름(○○중학교)과 표 이름(○○중)을 맞춘다', () => {
    expect(schoolKey('동대문중학교')).toBe('동대문중');
    expect(schoolKey('서울 ○○여자중학교')).toBe('서울○○여자중');
    expect(findSchool(schools, '동대문중학교', dongdaemun)?.achievement).toBe(64);
  });

  test('같은 이름이 여러 곳이면 단지에서 가까운 학교, 3km 밖이면 없음', () => {
    expect(findSchool(schools, '원당중학교', { lat: 37.592, lng: 126.66 })?.achievement).toBe(80);
    expect(findSchool(schools, '원당중학교', { lat: 37.656, lng: 126.835 })?.achievement).toBe(70);
    expect(findSchool(schools, '원당중학교', dongdaemun)).toBeNull();
  });

  test('이름이 안 맞으면 카카오가 찾은 학교 자리 150m 안, 단지 좌표가 없으면 이름이 하나뿐일 때만', () => {
    expect(findSchool(schools, '동대문중학교(구)', dongdaemun, { lat: 37.5742, lng: 127.0564 })?.name).toBe('동대문중');
    expect(findSchool(schools, '동대문중학교(구)', dongdaemun, { lat: 37.58, lng: 127.0564 })).toBeNull();
    expect(findSchool(schools, '동대문중학교', null)?.achievement).toBe(64);
    expect(findSchool(schools, '원당중학교', null)).toBeNull();
    expect(findSchool(schools, '  ', dongdaemun)).toBeNull();
  });

  test('학업성취도는 빈 칸에만 기본값으로 들어간다', () => {
    const d = emptyDraft();
    expect(withDefaults(d, { schoolAchievement: 64 }).location.school.achievement).toBe(64);
    d.location.school.achievement = 70.5;
    expect(withDefaults(d, { schoolAchievement: 64 }).location.school.achievement).toBe(70.5);
  });
});

test('표는 열 이름으로 읽는다(열 순서가 바뀌거나 특목고 열이 없어도)', () => {
  const file = { source: '', url: '', fetchedAt: '', columns: ['학교명', '학업성취도', '특목고', '위도', '경도'], schools: [['동대문중', 64, 4.2, 37.57, 127.05], ['신설중', null, null, 37.5, 127]] };
  expect(parseSchools(file)).toEqual([
    { name: '동대문중', achievement: 64, specialHigh: 4.2, lat: 37.57, lng: 127.05 },
    { name: '신설중', achievement: null, specialHigh: null, lat: 37.5, lng: 127 },
  ]);
  const old = { ...file, columns: ['학교명', '위도', '경도', '학업성취도'], schools: [['동대문중', 37.57, 127.05, 64]] };
  expect(parseSchools(old)).toEqual([{ name: '동대문중', achievement: 64, specialHigh: null, lat: 37.57, lng: 127.05 }]);
  expect(() => parseSchools({ ...file, columns: ['이름'] })).toThrow();
});

describe('public/middle-schools.json', () => {
  const file = JSON.parse(readFileSync(new URL('../../public/middle-schools.json', import.meta.url), 'utf8')) as SchoolsFile;
  const rows = parseSchools(file);

  test('출처와 받은 날이 있고, 학교마다 이름·좌표가 맞는 모양이다', () => {
    expect(file.source).toBeTruthy();
    expect(file.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rows.length).toBeGreaterThan(1000);
    for (const r of rows) {
      expect(r.name).toMatch(/중/);
      expect(r.achievement === null || (r.achievement > 0 && r.achievement <= 100)).toBe(true);
      expect(r.specialHigh === null || (r.specialHigh >= 0 && r.specialHigh <= 100)).toBe(true);
      expect(r.lat).toBeGreaterThan(36.5);
      expect(r.lng).toBeGreaterThan(125.5);
    }
  });

  test('가이드 예시 동네(답십리)에서 가장 가까운 동대문중을 찾는다', () => {
    expect(findSchool(rows, '동대문중학교', { lat: 37.5715, lng: 127.0563 })).toMatchObject({ name: '동대문중', achievement: 64, specialHigh: 4.2 });
  });
});
