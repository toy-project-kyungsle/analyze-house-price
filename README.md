# 아파트 수익률 계산기

단지와 평형만 고르면 국토교통부 실거래가로 **전고점·전저점·현재가**를 찾아 수익률을 계산하는 웹 앱.
Google Apps Script로 운영하던 같은 이름의 앱을 GitHub Pages용으로 다시 만들었다.

> 지금은 **샘플 데이터**(가상의 단지·가격)로 돈다. 실데이터 수집기는 공공데이터포털 인증키를 받은 뒤 붙인다.

## 실행

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 계산 로직 테스트 (vitest)
npm run build      # 타입 검사 + dist/ 빌드
npm run sample     # 샘플 데이터 다시 만들기 → public/data/
```

Node 18 이상.

## 구조

```
src/
  lib/            화면과 무관한 순수 로직 (테스트 대상)
    logic.ts      전고점·전저점·현재 찾기, 수익률 계산
    month.ts      'YYYYMM' 월 계산
    format.ts     억/만원 표시, 금액 입력 읽기
    area.ts       평형 환산
    search.ts     단지 검색 (초성 포함)
    types.ts      데이터 형식
  components/     React 컴포넌트
  api.ts          public/data JSON 읽기
  route.ts        주소 해시에 화면 상태 저장 (#/apt/<key>?area=&peak=&trough=)
scripts/
  make-sample-data.ts
public/data/      앱이 읽는 데이터 (지금은 샘플)
```

## 데이터 형식

수집기(GitHub Actions, 예정)는 아래 두 종류 파일을 만든다. 앱은 이 파일만 읽는다.

`public/data/index.json`: 검색용 단지 목록

```json
{ "updatedAt": "2026-12-08", "complexes": [
  { "key": "11230-0101", "name": "…", "sido": "서울", "sigungu": "동대문구", "dong": "답십리동", "year": 2005, "areas": [59.96, 84.97] }
] }
```

`public/data/apt/<key>.json`: 단지별 평형과 월별 거래

```json
{ "key": "11230-0101", "name": "…", "types": [
  { "area": 84.97, "supply": 112.4,
    "S": { "202107": [합계만원, 건수] },
    "J": { "202107": [합계만원, 건수] } }
] }
```

- `S`는 매매, `J`는 전세(월세 0인 전월세 거래). 해제된 거래는 뺀다.
- `supply`는 건축물대장 공급면적(전용 + 주거공용). 못 찾으면 `null`이고, 화면에서 전용면적으로 범위를 추정한다.

## 배포

`main`에 push하면 `.github/workflows/deploy.yml`이 테스트·빌드 후 GitHub Pages에 올린다.
처음 한 번은 저장소 **Settings → Pages → Source**를 **GitHub Actions**로 바꿔야 한다.

## 남은 일

1. 공공데이터포털에서 API 3개 활용신청 → 인증키를 GitHub Secret `DATA_GO_KR_KEY`로 등록
   - 아파트 매매 실거래가 상세 자료, 아파트 전월세 실거래가 자료, 건축HUB 건축물대장정보
2. 수집기 작성: 시군구 × 계약월로 받아 단지·전용면적별로 묶고 위 형식으로 저장 (GitHub Actions 정기 실행)
