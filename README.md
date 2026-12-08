# 아파트 수익률 계산기

단지와 평형만 고르면 국토교통부 실거래가로 **전고점·전저점·현재가**를 찾아 수익률을 계산하는 웹 앱.
Google Apps Script로 운영하던 같은 이름의 앱을 GitHub Pages용으로 다시 만들었다.

국토교통부 실거래가(매매·전월세)와 건축물대장을 공공데이터포털 API로 받아 정적 JSON으로 만들고, GitHub Pages에서 보여준다.

## 실행

```bash
npm install
npm run dev        # http://localhost:5173 (데이터가 없으면 샘플 데이터를 먼저 만든다)
npm test           # 계산 로직·수집기 테스트 (vitest)
npm run build      # 타입 검사 + dist/ 빌드
```

Node 18 이상.

## 데이터 모으기

`.env`에 공공데이터포털 인증키(일반 인증키 Decoding)를 넣는다. 이 파일은 커밋되지 않는다.

```
DATA_GO_KR_KEY=...
```

필요한 활용신청 3개: [아파트 매매 실거래가 **상세** 자료](https://www.data.go.kr/data/15126468/openapi.do), [아파트 전월세 실거래가 자료](https://www.data.go.kr/data/15126474/openapi.do), [건축HUB 건축물대장정보 서비스](https://www.data.go.kr/data/15134735/openapi.do)

```bash
npm run collect -- --regions capital           # 수도권 (seoul · incheon · gyeonggi 로 나눠도 된다)
npm run collect -- --regions 11230,11440       # 시군구 코드로
npm run collect -- --regions seoul --dry-run   # 받을 목록만 보기
npm run data                                   # data/ → public/data (앱이 읽는 형식)
npm run sample                                 # 샘플 데이터로 되돌리기
```

수집기(`scripts/collect/`)는 하루 호출 한도 안에서 쓸모 있는 것부터 받는다.

- **API별 예산**: 매매·전월세·건축물대장은 한도가 따로다. 날짜별로 쓴 양을 `data/usage.json`에 남겨 같은 날 여러 번 돌려도 넘지 않는다(기본 9,500).
- **초당 제한**: 걸리면 멈추지 않고 그 API만 요청 간격을 늘렸다가, 잘 되면 다시 줄인다.
- **순서**: ① 최근 3개월 다시 받기(신고·해제가 계속 들어온다) → ② 거르기 규칙이 바뀐 달 다시 받기 → ③ 3~12개월 전 달 중 30일 넘게 안 본 달 다시 받기 → ④ 안 받은 달을 시군구 하나씩 채우기 → ⑤ 거래 많은 단지부터 공급면적 찾기
- **이어 받기**: 한도 초과·Ctrl+C로 멈춰도 받은 데까지 저장하고, 다음 실행에서 이어 받는다.
- **건축물대장 아끼기**: 단지 전체(수천 행)를 받지 않고, 그 평형이 거래된 동의 첫 페이지만 본다. 단지당 평균 1~2회.

### 자동 수집 (GitHub Actions)

`.github/workflows/collect.yml`이 매일 03:00(KST)에 수도권을 수집해 **`data` 브랜치**에 커밋 하나로 덮어쓰고, 끝나면 Deploy가 그 데이터로 사이트를 다시 만든다. 손으로 돌릴 때는 Actions → Collect → Run workflow에서 지역과 예산을 고를 수 있다.

처음 한 번 필요한 설정:

1. Settings → Secrets and variables → Actions → `DATA_GO_KR_KEY`
2. Settings → Pages → Source → **GitHub Actions**

## 구조

```
src/
  lib/              화면과 무관한 순수 로직 (테스트 대상)
    logic.ts        전고점·전저점·현재 찾기, 수익률 계산
    month.ts · format.ts · area.ts · search.ts · types.ts
  components/       React 컴포넌트
  api.ts            public/data JSON 읽기
  route.ts          주소 해시에 화면 상태 저장 (#/apt/<key>?area=&peak=&trough=)
scripts/
  collect/          수집기
    collect.ts      진입점: 우선순위 계획, 예산 분배, 이어 받기
    client.ts       API 호출, 예산, 속도 조절, 오류 판정
    transactions.ts 시군구×월 응답을 단지·전용면적별로 묶기
    supply.ts       건축물대장으로 공급면적 찾기
    store.ts        data/ 저장소 읽고 쓰기
    build.ts        data/ → public/data (가까운 전용면적은 한 평형으로 합침)
    regions.ts      시군구 코드
  data.ts           public/data 만들기 (실데이터 또는 샘플)
  sample.ts         샘플 데이터
data/               수집 저장소 (커밋하지 않음, Actions에서는 data 브랜치)
public/data/        앱이 읽는 데이터 (생성물, 커밋하지 않음)
```

## 데이터 형식

`public/data/index.json`: 검색용 단지 목록

```json
{ "updatedAt": "2026-12-09", "complexes": [
  { "key": "11230-2587", "name": "래미안위브", "sido": "서울", "sigungu": "동대문구", "dong": "답십리동", "year": 2014, "areas": [59.97, 84.98] }
] }
```

`public/data/apt/<key>.json`: 단지별 평형과 월별 거래

```json
{ "key": "11230-2587", "name": "래미안위브", "types": [
  { "area": 84.98, "supply": 109.94,
    "S": { "202107": [합계만원, 건수] },
    "J": { "202107": [합계만원, 건수] } }
] }
```

- `key`는 실거래가 API의 단지 일련번호(`aptSeq`).
- `S`는 매매(해제·직거래 제외), `J`는 전세(월세 0인 거래 중 갱신계약 제외. 2021.06 전월세신고제 전에는 구분이 없어 모두 넣는다).
- 거르기 규칙을 바꾸면 `scripts/collect/transactions.ts`의 `RULE`을 올린다. 예전 규칙으로 받은 달은 수집기가 알아서 다시 받는다.
- `supply`는 건축물대장 공급면적(전유 + 주거공용). 못 찾으면 `null`이고, 화면에서 전용면적으로 범위를 추정한다.
- 전용면적이 0.5㎡ 미만으로 차이 나는 타입(59.96·59.97·59.99 등)은 한 평형으로 합친다.

## 남은 일

- 수도권 밖으로 넓히기: `npm run discover`로 시군구 코드를 확인해 `scripts/collect/regions.ts`에 추가. 전국이면 검색 목록(index.json, 수도권 2.4MB)을 시도별로 나누는 게 좋다.
