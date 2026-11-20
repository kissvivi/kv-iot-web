<template>
  <header class="page-header">
    <div class="page-heading">
      <h1>{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="page-actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.page-heading {
  min-width: 0;
}

.page-heading h1 {
  margin: 0;
  color: #172033;
  font-size: 21px;
  font-weight: 600;
  line-height: 30px;
}

.page-heading p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 13px;
  line-height: 21px;
}

.page-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
}

@media (max-width: 680px) {
  .page-header {
    align-items: stretch;
    flex-direction: column;
  }

  .page-actions {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
}
</style>
