// 휴대폰(화면의 짧은 쪽이 600px 미만)은 0.8배로 줄여 보여 줘서 한 화면에 더 많이 들어오게 한다.
// 그만큼 레이아웃 폭이 넓어진다(375px 폰이면 469px). 데스크톱 브라우저는 viewport를 보지 않고, 태블릿은 그대로 둔다.
// viewport 태그는 useHead가 관리해서 DOM을 직접 고치면 페이지가 바뀔 때 되돌려 놓는다. 그래서 useHead로 덮어쓴다.
// 아이폰은 16px보다 작게 보이는 입력칸을 누르면 화면을 확대해 버려서 ios-zoom을 달아 입력칸 글자를 키운다(main.css).
export default defineNuxtPlugin(() => {
  if (Math.min(screen.width, screen.height) >= 600) return;
  useHead({
    meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=0.8' }],
    htmlAttrs: /iPhone|iPod/.test(navigator.userAgent) ? { class: 'ios-zoom' } : {},
  });
});
