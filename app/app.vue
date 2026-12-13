<script setup lang="ts">
const route = useRoute();
const { message } = useToast();
</script>

<template>
  <header class="topbar no-print">
    <div class="topbar-inner">
      <NuxtLink class="brand" to="/">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32"><path d="M7 21l6-6 4 4 8-9" /></svg>
        </span>
        아파트 수익률 보고서
      </NuxtLink>
      <SearchBox v-if="route.path !== '/'" class="topbar-search" compact />
    </div>
  </header>

  <main class="main">
    <NuxtPage />
  </main>

  <footer class="footer no-print">
    <p>데이터: 국토교통부 아파트 매매·전월세 실거래가, 건축물대장 (공공데이터포털)</p>
    <p>참고용 계산이에요. 실제 거래가·세금·이자는 반영하지 않아요.</p>
  </footer>

  <Transition name="toast">
    <p v-if="message" class="toast no-print" role="status">{{ message }}</p>
  </Transition>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  border-bottom: 1px solid var(--line);
  background: var(--paper);
}

.topbar-inner {
  display: flex;
  align-items: center;
  gap: 20px;
  max-width: 920px;
  height: 60px;
  margin: 0 auto;
  padding: 0 20px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  text-decoration: none;
  white-space: nowrap;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--ink);
}

.brand-mark svg {
  width: 18px;
  fill: none;
  stroke: var(--ink-contrast);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.topbar-search {
  flex: 1;
  max-width: 420px;
  margin-left: auto;
}

.main {
  max-width: 920px;
  margin: 0 auto;
  padding: 28px 20px 64px;
}

.footer {
  padding: 24px 20px 40px;
  color: var(--text-3);
  font-size: 12px;
  text-align: center;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 50;
  transform: translateX(-50%);
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--ink-contrast);
  font-size: 14px;
  font-weight: 600;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

@media (max-width: 640px) {
  .brand {
    font-size: 0;
    gap: 0;
  }

  .main {
    padding: 16px 12px 48px;
  }
}

@media print {
  .main {
    max-width: none;
    padding: 0;
  }
}
</style>
