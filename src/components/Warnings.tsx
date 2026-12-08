import type { Warning } from '../lib/logic';
import { ymLabel } from '../lib/month';
import { Icon } from './Icon';

export function Warnings({ warnings, onPick, tiny = false }: { warnings: Warning[]; onPick(kind: 'peak' | 'trough'): void; tiny?: boolean }) {
  if (!warnings.length && !tiny) return null;
  return (
    <ul className="warnings">
      {tiny && (
        <li className="warn">
          <Icon name="info" />
          <span className="warn-text">전용 30㎡ 미만만 있는 단지예요. 도시형 생활주택처럼 일반 아파트와 시세 흐름이 다를 수 있어요.</span>
        </li>
      )}
      {warnings.map((w) => (
        <li key={w.code} className="warn">
          <Icon name="alert" />
          <span className="warn-text">
            {w.code === 'no-sale' && '이 평형은 2021년 이후 매매 거래가 없어 수익률을 계산할 수 없어요.'}
            {w.code === 'stale' && (
              <>
                최근 {w.months}개월 동안 매매가 없었어요. 현재가는 <b>{ymLabel(w.ym)}</b> 거래 기준이에요.
              </>
            )}
            {w.code === 'thin-peak' && (
              <>
                전고점(<b>{ymLabel(w.ym)}</b>) 매매가 1건뿐이라 대표값으로 보기 어려울 수 있어요.
              </>
            )}
            {w.code === 'thin-trough' && (
              <>
                전저점(<b>{ymLabel(w.ym)}</b>) 매매가 1건뿐이라 대표값으로 보기 어려울 수 있어요.
              </>
            )}
          </span>
          {(w.code === 'thin-peak' || w.code === 'thin-trough') && (
            <button type="button" className="warn-action" onClick={() => onPick(w.code === 'thin-peak' ? 'peak' : 'trough')}>
              직접 고르기
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
