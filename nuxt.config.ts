// GitHub Pages에 정적 파일로 올린다. 서버가 없으므로 SPA로 만들고(ssr: false),
// 단지 데이터(public/data/*.json)는 브라우저에서 읽는다.
// 보고서 입력은 브라우저 저장소에 두기 때문에 서버 렌더링으로 얻을 것도 없다.

// 저장소 하위 경로(/analyze-house-price/)에 올릴 때는 NUXT_APP_BASE_URL로 넘긴다.
// head의 링크는 이 경로를 알아서 붙여 주지 않아서 파비콘 주소에 직접 붙인다.
const baseURL = process.env.NUXT_APP_BASE_URL ?? '/';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  devtools: { enabled: false },
  css: ['pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css', '~/assets/css/main.css'],
  app: {
    baseURL,
    head: {
      htmlAttrs: { lang: 'ko' },
      title: '아파트 수익률 보고서',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: '아파트 단지 하나를 고르면 수익률 보고서 틀을 채워 드려요' },
      ],
      // 상단 로고(brand-mark)와 같은 그림. svg는 다크 모드에서 색을 뒤집고, ico·애플 아이콘은 밝은 색 그대로다
      link: [
        { rel: 'icon', href: `${baseURL}favicon.ico`, sizes: '32x32' },
        { rel: 'icon', href: `${baseURL}favicon.svg`, type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: `${baseURL}apple-touch-icon.png` },
      ],
    },
  },
  runtimeConfig: {
    public: {
      // 카카오맵 JavaScript 키. 빌드할 때 NUXT_PUBLIC_KAKAO_JS_KEY로 넣는다(로컬은 .env, 배포는 GitHub Secrets).
      // 비어 있으면 지도·주변 시설 찾기 없이 손으로 채우는 보고서가 된다.
      kakaoJsKey: '',
    },
  },
  typescript: { strict: true },
});
