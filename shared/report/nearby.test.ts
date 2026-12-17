import { describe, expect, test } from 'vitest';
import { splitNames } from './draft';
import {
  departmentStores, DESTINATIONS, distanceLabel, nearestDepartmentStore, marts, namesText, nearestMiddleSchool,
  transitRouteUrl, type KakaoPlace,
} from './nearby';

const place = (place_name: string, category_name: string, distance: number): KakaoPlace => ({
  place_name, category_name, distance: String(distance), x: '127.05', y: '37.57',
});

describe('주변 시설 거르기', () => {
  test('백화점: 분류와 이름이 모두 백화점이고 1km 안인 곳만, 가까운 순', () => {
    const found = departmentStores([
      place('현대백화점 신촌점', '가정,생활 > 백화점 > 현대백화점', 1500),
      place('롯데백화점 청량리점', '가정,생활 > 백화점 > 롯데백화점', 820),
      place('롯데백화점 청량리점 주차장', '교통,수송 > 주차장 > 백화점', 800),
      place('롯데백화점 청량리점', '가정,생활 > 백화점 > 롯데백화점', 820),
      place('백화점식당', '음식점 > 한식', 100),
      place('답십리그릇백화점', '가정,생활 > 생활용품점 > 주방용품', 60),
    ]);
    expect(found.map((p) => p.name)).toEqual(['롯데백화점 청량리점']);
  });

  test('백화점: 이름에 백화점이 없어도 분류가 백화점이면 센다', () => {
    const found = departmentStores([place('AK플라자 분당점', '가정,생활 > 백화점 > AK플라자', 700)]);
    expect(found.map((p) => p.name)).toEqual(['AK플라자 분당점']);
  });

  test('1km 밖이라도 가장 가까운 백화점은 알려 준다', () => {
    const stores = [place('롯데백화점 청량리점', '가정,생활 > 백화점 > 롯데백화점', 1040)];
    expect(departmentStores(stores)).toEqual([]);
    expect(nearestDepartmentStore(stores)?.name).toBe('롯데백화점 청량리점');
  });

  test('대형마트: 대형마트 분류만', () => {
    const found = marts([
      place('홈플러스 동대문점', '가정,생활 > 대형마트 > 홈플러스', 900),
      place('롯데마트 청량리점', '가정,생활 > 대형마트 > 롯데마트', 450),
      place('답십리마트', '가정,생활 > 슈퍼마켓', 50),
    ]);
    expect(found.map((p) => p.name)).toEqual(['롯데마트 청량리점', '홈플러스 동대문점']);
  });

  test('중학교: 초·고등학교는 빼고 가장 가까운 곳', () => {
    const school = nearestMiddleSchool([
      place('답십리초등학교', '교육,학습 > 학교 > 초등학교', 100),
      place('동대문중학교', '교육,학습 > 학교 > 중학교', 350),
      place('전농중학교', '교육,학습 > 학교 > 중학교', 600),
    ]);
    expect(school?.name).toBe('동대문중학교');
    expect(nearestMiddleSchool([])).toBeNull();
  });

  test('보고서 칸 글: 없으면 없음이라 개수에 들어가지 않는다', () => {
    expect(namesText([])).toBe('없음');
    expect(splitNames(namesText([]))).toEqual([]);
    const found = marts([place('이마트 청계천점', '가정,생활 > 대형마트 > 이마트', 300)]);
    expect(namesText(found)).toBe('이마트 청계천점');
  });

  test('거리 표시', () => {
    expect(distanceLabel(820)).toBe('820m');
    expect(distanceLabel(1200)).toBe('1.2km');
  });
});

describe('카카오맵 길찾기 링크', () => {
  const gangnam = DESTINATIONS[0];

  test('단지 좌표가 있으면 출발·도착을 다 채운 대중교통 길찾기', () => {
    expect(transitRouteUrl(gangnam, { name: '래미안 대치팰리스', lat: 37.4945, lng: 127.0632 })).toBe(
      `https://map.kakao.com/link/by/traffic/${encodeURIComponent('래미안 대치팰리스')},37.4945,127.0632/${encodeURIComponent('강남역')},37.498086,127.028001`,
    );
  });

  test('단지 좌표를 모르면 도착지만 채운다', () => {
    expect(transitRouteUrl(gangnam, null)).toBe(`https://map.kakao.com/link/to/${encodeURIComponent('강남역')},37.498086,127.028001`);
  });

  test('이름의 쉼표·빗금이 좌표 칸을 깨지 않는다', () => {
    const url = transitRouteUrl(gangnam, { name: '한신1,2차/상가', lat: 37.5, lng: 127 });
    expect(url).toContain(`/${encodeURIComponent('한신1 2차 상가')},37.5,127/`);
  });
});
