import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** --key value · --key=value · --flag */
export function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) args[k] = v;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i];
    else args[k] = true;
  }
  return args;
}

/** 환경변수 DATA_GO_KR_KEY, 없으면 .env에서 읽는다 */
export function loadKey(): string {
  if (process.env.DATA_GO_KR_KEY) return process.env.DATA_GO_KR_KEY.trim();
  const env = join(ROOT, '.env');
  if (existsSync(env)) {
    const line = readFileSync(env, 'utf8').split('\n').find((l) => l.startsWith('DATA_GO_KR_KEY='));
    if (line) return line.slice('DATA_GO_KR_KEY='.length).trim();
  }
  throw new Error('DATA_GO_KR_KEY가 없어요. .env 파일이나 환경변수에 넣어 주세요');
}
