// 단지 이름 정리. 실거래가 데이터는 한 단지를 고층/저층으로 나눠 이름에 붙이는데(상계주공2(고층)),
// 이 앱에서는 나누지 않으므로 수집할 때부터 이름에서 뺀다.

const FLOOR = /고층|저층/;

export const hasFloorTag = (raw: string) => FLOOR.test(raw);

/** '상계주공2(고층)' → '상계주공2', '개운저층' → '개운', '저층주공8' → '주공8', '샛별한양6(고층1109-4)' → '샛별한양6(1109-4)' */
export function cleanName(raw: string): string {
  const s = raw
    .replace(/고층|저층/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s || raw;
}
