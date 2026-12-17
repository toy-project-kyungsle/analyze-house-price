// 앱이 읽는 public/data를 만든다.
//
//   npm run data                 data/에 수집한 게 있으면 실데이터로, 없으면 샘플로
//   npm run data -- --sample     샘플로
//   npm run data -- --if-missing public/data가 이미 있으면 그대로 둔다(npm run dev 전에 자동으로 돈다)

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildAppData } from './collect/build';
import { hasData } from './collect/store';
import { writeSample } from './sample';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}public/data`;
const DATA = `${ROOT}data`;
const args = process.argv.slice(2);

// meta.json이 없는 예전 생성물이면 새로 만든다
if (args.includes('--if-missing') && existsSync(`${OUT}/meta.json`)) process.exit(0);

if (!args.includes('--sample') && hasData(DATA)) {
  console.log(`실데이터: 단지 ${buildAppData(DATA, OUT)}곳 → public/data`);
} else {
  console.log(`샘플 데이터: 단지 ${writeSample(OUT)}곳 → public/data`);
}
