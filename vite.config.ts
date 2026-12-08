import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// GitHub Pages 하위 경로(/<repo>/)에서도 돌도록 상대 경로로 빌드한다
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
});
