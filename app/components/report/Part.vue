<!-- 보고서의 큰 단락(PART1~3). 주차를 함께 보여 줘서 이번 주에 어디까지 쓰면 되는지 알 수 있게 한다. -->
<script setup lang="ts">
defineProps<{ part: number; week: number; title: string }>();
</script>

<template>
  <section class="part" :aria-labelledby="`part-${part}`">
    <header class="head">
      <p class="eyebrow">PART{{ part }} · {{ week }}주차</p>
      <h2 :id="`part-${part}`">{{ title }}</h2>
    </header>
    <div class="body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.part {
  padding: 28px;
  border-radius: var(--radius);
  background: var(--paper);
  box-shadow: var(--shadow);
}

.head {
  margin-bottom: 20px;
}

.eyebrow {
  color: var(--text-3);
  font-size: 13px;
  font-weight: 700;
}

h2 {
  font-size: 22px;
  letter-spacing: -0.01em;
}

.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr); /* 안쪽 표가 넓어도 화면 폭을 넘지 않게 */
  gap: 28px;
}

@media (max-width: 640px) {
  .part {
    padding: 20px 16px;
  }
}

@media print {
  .part {
    padding: 0;
    box-shadow: none;
  }
}
</style>
