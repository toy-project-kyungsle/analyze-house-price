import { defineConfig } from 'vitest/config';

// 화면과 무관한 로직(shared)과 수집기(scripts)만 테스트한다. Nuxt 없이 돈다.
export default defineConfig({
  test: { include: ['shared/**/*.test.ts', 'scripts/**/*.test.ts'] },
});
