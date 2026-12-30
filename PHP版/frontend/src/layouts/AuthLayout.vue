<script setup lang="ts">
defineProps<{
  title: string
  subtitle: string
}>()
</script>

<template>
  <div class="auth-shell">
    <div class="auth-card">
      <div class="auth-brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5.5A1.5 1.5 0 0 1 4 15.5z" />
            <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h4.5a1.5 1.5 0 0 0 1.5-1.5z" />
          </svg>
        </span>
        <span class="brand-name">美好时光集</span>
      </div>

      <header class="auth-head">
        <h1>{{ title }}</h1>
        <p class="muted">{{ subtitle }}</p>
      </header>

      <div class="auth-body">
        <slot />
      </div>

      <footer v-if="$slots.footer" class="auth-foot">
        <slot name="footer" />
      </footer>
    </div>

    <p class="auth-note tiny">把细碎的日常收进纸页里，慢慢翻。</p>
  </div>
</template>

<style scoped>
.auth-shell {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 32px 18px;
}

.auth-card {
  width: 100%;
  max-width: 430px;
  padding: 28px 30px 26px;
  border: 1px solid var(--line);
  border-radius: 26px;
  background: var(--surface);
  box-shadow: var(--shadow-md);
  position: relative;
  overflow: hidden;
}

/* 纸张质感：顶部一道暖色晕染 */
.auth-card::before {
  content: '';
  position: absolute;
  inset: 0 0 auto 0;
  height: 108px;
  background: linear-gradient(180deg, var(--glow), transparent);
  pointer-events: none;
}

.auth-brand {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 20px;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 11px;
  background: var(--clay-soft);
  border: 1px solid var(--line-strong);
  color: var(--clay-deep);
}

.brand-name {
  font-family: var(--font-display);
  font-size: 17px;
  color: var(--ink);
  letter-spacing: 0.04em;
}

.auth-head {
  position: relative;
  margin-bottom: 22px;
}

.auth-head h1 {
  font-size: 24px;
  margin-bottom: 4px;
}

.auth-body {
  position: relative;
}

.auth-foot {
  position: relative;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--line-soft);
  text-align: center;
  font-size: 13.5px;
  color: var(--ink-mute);
}

.auth-note {
  color: var(--ink-faint);
  font-size: 12.5px;
}

@media (max-width: 480px) {
  /* 移动端顶部对齐，软键盘弹出时表单可自然滚动，不会被垂直居中裁掉 */
  .auth-shell {
    justify-content: flex-start;
    gap: 12px;
    padding: calc(20px + env(safe-area-inset-top)) 14px calc(20px + env(safe-area-inset-bottom));
  }

  .auth-card {
    padding: 22px 18px 20px;
    border-radius: 20px;
  }

  .auth-brand {
    margin-bottom: 16px;
  }

  .auth-head {
    margin-bottom: 18px;
  }

  .auth-head h1 {
    font-size: 21px;
  }

  .auth-head .muted {
    font-size: 13.5px;
    line-height: 1.6;
  }

  .auth-foot {
    margin-top: 18px;
    padding-top: 14px;
  }

  .auth-note {
    text-align: center;
  }
}
</style>
