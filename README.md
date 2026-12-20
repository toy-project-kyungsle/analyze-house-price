# 아파트 수익률 보고서

단지 하나를 고르면 「아파트 수익률 보고서 가이드」의 틀(PART1 입지분석 → PART2 수익률 분석 → PART3 투자 결론)을 채워 주는 사이트.
국토교통부 실거래가로 전고점·전저점·현재 시세와 수익률을 자동으로 넣고, 나머지 칸은 가이드 순서대로 안내하며 등급(S/A/B/C)을 매긴다.
쓴 내용은 브라우저(localStorage)에 단지별로 저장돼 1~3주차에 이어 쓰고, 제출용 글(마크다운: 노션·게시판에 붙이면 제목과 목록이 산다)로 복사하거나 인쇄할 수 있다.

Nuxt 4(SPA) + Vue 3로 만들어 GitHub Pages에 정적 파일로 올린다. 데이터는 공공데이터포털 API로 받아 정적 JSON으로 만든다.

## 실행

```bash
npm install
npm run dev        # http://localhost:3000 (데이터가 없으면 샘플 데이터를 먼저 만든다)
npm test           # 보고서·계산 로직·수집기 테스트 (vitest)
npm run typecheck  # 앱(vue-tsc) + 수집기 타입 검사
npm run generate   # .output/public 정적 빌드
```

Node 22.21 이상(Nuxt 4 요구).

카카오맵: 카카오 앱에서 [카카오맵] 사용 설정을 켜고, JavaScript SDK 도메인에 접속 주소를 등록한 뒤 JavaScript 키를 `NUXT_PUBLIC_KAKAO_JS_KEY`로 넣는다(로컬 `.env`, 배포 GitHub Secret). 키가 없으면 지도 없이 손으로 채운다.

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
npm run aptgin                                 # 시군구 인구수·입주물량(부동산지인, 받은 지 30일 안 된 곳은 건너뜀)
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

화면(Vue)과 계산(순수 TS)을 나눈다. 계산은 `shared/`에만 두고 테스트하며, 화면은 그 결과를 보여 주고 입력을 돌려줄 뿐이다.

```
shared/                 화면·Nuxt와 무관한 순수 로직 (테스트 대상, 수집기도 같이 쓴다)
  market.ts             전고점·전저점·현재 찾기, 이상치, 투자·내집마련 수익률
  report/
    grades.ts           가이드 등급 기준 (직장·교통·학군·환경·공급)
    supply.ts           공급: 적정수요·3년 입주량·배율, 몇 년부터 셀지
    draft.ts            사용자 입력 모델, 저장값 되살리기, 평형·시점·시세 바꾸기
    prices.ts           실거래 시세 + 고친 값 → 시점별 시세, 시나리오 수익률
    report.ts           단지 데이터 + 입력 → 화면이 쓰는 보고서 값(buildReport)
    checks.ts           PART3 다섯 가지 질문
    export.ts           제출용 글(마크다운)
    schools.ts          중학교 학업성취도 표에서 보고서의 중학교 찾기
  month.ts · format.ts · area.ts · search.ts · types.ts
app/
  pages/                index(검색·쓰던 보고서), report(?apt=<단지키>)
  composables/          useAptData(데이터 읽기), useReportDraft(저장), useReport(보고서 상태 provide/inject)
  components/report/    Document → Cover · Location(PART1) · Returns(PART2) · Conclusion(PART3)
  components/form/      숫자·금액·서술형·O/X 입력
scripts/
  collect/              수집기 (아래 '데이터 모으기')
  data.ts · sample.ts   public/data 만들기 (실데이터 또는 샘플)
data/                   수집 저장소 (커밋하지 않음, Actions에서는 data 브랜치)
public/data/            앱이 읽는 데이터 (생성물, 커밋하지 않음)
```

### 보고서 칸과 출처

| 칸 | 지금 | 
|---|---|
| 연식, 위치, 시세(전고점·전저점·현재), 수익률 | 실거래가로 자동 |
| 위치 지도, 1km 안 백화점·대형마트, 가장 가까운 중학교 | 카카오맵으로 찾아 빈 칸에 '자동'으로 채움 (`NUXT_PUBLIC_KAKAO_JS_KEY`) |
| 세대수 | 건축물대장 총괄표제부(없으면 표제부 공동주택 합)로 자동 |
| 강남·여의도·시청까지 대중교통 시간 | GitHub Actions가 카카오로 잰다(`KAKAO_REST_KEY`). 시간은 카카오 응답의 첫 경로(앱이 추천순 맨 위에 보여 주는 경로)로 잰다(가장 빠른 경로는 환승이 많아 앱보다 5~16분 빨랐다). 가까운 역에서 잰 시간 + 걷는 시간 + 역에 들어가는 시간(3분)으로 먼저 추정하고, 하루 900건 안에서 값이 없는 단지(역이 먼 동네)부터, 그다음 거래 많은 단지부터 직접 잰 값으로 바꾼다. 매일 30곳은 추정이 있는 단지를 먼저 재서, 실행 로그 끝 '추정 검증'에 직접 잰 값과 추정의 차이를 남긴다 |
| 구 종사자수 | 교재 직장 데이터(`scripts/collect/workers.json`)로 자동. 인천 제물포구·영종구·검단구는 교재에 없어 직접 입력 |
| 학업성취도 | 가장 가까운 중학교를 `public/middle-schools.json`(네이버 부동산 학교 정보를 다른 사람이 정리한 것 중 수도권 1,307곳, 정수 %)에서 찾아 자동. 같은 표의 특목고 진학률도 참고로 보여 준다(등급·제출용 글에는 넣지 않는다). 같은 이름 학교가 여러 곳이면 단지에서 가까운 곳. 가이드의 아실 값(소수점 한 자리)과 반올림만큼 다를 수 있다 |
| 공급 | 가이드처럼 부동산지인 값을 쓴다. GitHub Actions가 시군구마다 인구수(인구/세대수 화면, 행정안전부 기준)와 연도별 입주물량(수요/입주 화면, 분양 + 임대)을 받아 '자동'으로 채운다(`npm run aptgin`, 30일마다). 연 적정수요(인구수 × 0.5%), 3년 합계, 연평균, 배율, 등급(S 0.5배 이하 · A 1배 이내 · B 2배 이내 · C 2배 초과)은 계산. 10월부터는 다음 해부터 3년을 센다(바꿀 수 있다). 공개 자료(한국부동산원 입주예정물량)는 2년 치뿐이라 가이드의 3년을 못 채워 쓰지 않았다 |
| 가치판단, 느낀점, 결론 O/X | 직접 작성 (O/X 옆에 세대수·수익률·전세가율·입주물량 근거 표시) |

## 데이터 형식

`public/data/meta.json`: 데이터 기준일. 보고서는 이것만 받고, 큰 검색 목록은 검색할 때만 받는다

```json
{ "updatedAt": "2026-12-09" }
```

`public/data/index.json`: 검색용 단지 목록

```json
{ "updatedAt": "2026-12-09", "complexes": [
  { "key": "11230-2587", "name": "래미안위브", "sido": "서울", "sigungu": "동대문구", "dong": "답십리동", "year": 2014, "households": 2652, "areas": [59.97, 84.98] }
] }
```

- `households`는 세대수(단지 파일과 같은 값). 검색 결과에 연식과 함께 보인다. 못 찾은 단지에는 이 칸이 없다.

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

- 세대수를 K-apt 공동주택 기본정보로 바꾸기(건축물대장은 지번 하나만 세서 큰 단지가 적게 나온다)

## API 사용 제한

- 공공데이터포털: Actions에서만 부른다. API별 하루 예산(기본 9,500)을 `data/usage.json`에 세서 넘기지 않는다.
- 카카오 대중교통: Actions에서만 부른다(REST 키는 브라우저에 나가지 않는다). 하루 900건 예산.
- 부동산지인: Actions에서만, 로그인 없이 보이는 화면과 같은 요청을 시군구마다 2번(1.5초 간격) 부른다. 시군구마다 30일에 한 번. 보고서에 필요한 숫자(인구수, 해마다 입주량)만 남긴다. 화면이 바뀌어 못 읽으면 예전 값을 둔다.
- 카카오맵(브라우저): 단지 하나 열 때 1번으로 세어 브라우저마다 1분 6번 · 1시간 40번 · 하루 150번까지만 지도를 띄운다. 찾은 주변 시설은 30일 동안 저장해 다시 검색하지 않는다.
- 키 자체를 지키는 마지막 방어선은 카카오 콘솔이다: JavaScript 키 도메인 제한, 비즈월렛·유료 API를 켜지 않기(무료 한도를 넘으면 요금 대신 오류가 난다).

- 수도권 밖으로 넓히기: `npm run discover`로 시군구 코드를 확인해 `scripts/collect/regions.ts`에 추가. 전국이면 검색 목록(index.json, 수도권 2.4MB)을 시도별로 나누는 게 좋다.
