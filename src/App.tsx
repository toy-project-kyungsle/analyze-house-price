import { useEffect, useState } from 'react';
import { loadIndex } from './api';
import { Home } from './components/Home';
import { Report } from './components/Report';
import { SearchBox } from './components/SearchBox';
import type { DataIndex } from './lib/types';
import { useRoute } from './route';
import { Toaster } from './toast';

export function App() {
  const route = useRoute();
  const [index, setIndex] = useState<DataIndex | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadIndex().then(setIndex, () => setError(true));
  }, []);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/" aria-label="아파트 수익률 계산기 처음으로">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32">
                <path d="M7 21l6-6 4 4 8-9" />
              </svg>
            </span>
            <span className="brand-name">아파트 수익률 계산기</span>
          </a>
          {index?.sample && (
            <span className="sample-badge" title="가상의 단지와 가격으로 만든 샘플 데이터예요. 실제 시세가 아니에요.">
              샘플 데이터
            </span>
          )}
          {route && (
            <div className="topbar-search">
              <SearchBox />
            </div>
          )}
        </div>
      </header>

      <main className="main">{route ? <Report route={route} index={index} /> : <Home index={index} error={error} />}</main>

      <footer className="footer">
        <p>데이터: 국토교통부 아파트 매매·전월세 실거래가, 건축물대장 (공공데이터포털)</p>
        <p>참고용 계산이에요. 실제 거래가·세금·이자는 반영하지 않아요.</p>
      </footer>
      <Toaster />
    </>
  );
}
