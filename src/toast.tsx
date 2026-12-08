import { useEffect, useState, useSyncExternalStore } from 'react';

let current = { id: 0, message: '' };
const subs = new Set<() => void>();

export function toast(message: string) {
  current = { id: current.id + 1, message };
  subs.forEach((f) => f());
}

export function Toaster() {
  const t = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
  const [shownId, setShownId] = useState(0);

  useEffect(() => {
    if (!t.id) return;
    setShownId(t.id);
    const timer = setTimeout(() => setShownId(0), 2200);
    return () => clearTimeout(timer);
  }, [t.id]);

  return (
    <div className={`toast${shownId === t.id && t.id ? ' is-on' : ''}`} role="status" aria-live="polite">
      {t.message}
    </div>
  );
}
