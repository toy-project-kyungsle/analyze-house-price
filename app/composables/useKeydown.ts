/** 컴포넌트가 떠 있는 동안 키 하나를 듣는다 */
export function useKeydown(key: string, handler: () => void) {
  const listener = (e: KeyboardEvent) => {
    if (e.key === key) handler();
  };
  onMounted(() => window.addEventListener('keydown', listener));
  onBeforeUnmount(() => window.removeEventListener('keydown', listener));
}
