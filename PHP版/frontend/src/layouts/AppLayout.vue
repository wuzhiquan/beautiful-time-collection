<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { CalendarDays, ChevronRight, Images, LayoutDashboard, LogOut, NotebookPen, Stamp, User } from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import UserAvatar from '../components/UserAvatar.vue'
import { formatMonthDay } from '../utils/date'
import { useNow } from '../composables/useNow'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { now } = useNow(60_000)

const navItems = [
  { key: 'dashboard', label: '看板', to: { name: 'dashboard' }, icon: LayoutDashboard },
  { key: 'entries', label: '生活记录', to: { name: 'entries' }, icon: NotebookPen },
  { key: 'calendar', label: '日历', to: { name: 'calendar' }, icon: CalendarDays },
  // { key: 'memories', label: '回忆', to: { name: 'memories' }, icon: History },
  { key: 'gallery', label: '相册', to: { name: 'gallery' }, icon: Images },
  { key: 'postcards', label: '明信片', to: { name: 'postcards' }, icon: Stamp },
  { key: 'profile', label: '我的', to: { name: 'profile' }, icon: User },
] as const

const pageTitle = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : '看板'))
const todayText = computed(() => formatMonthDay(now.value))
const email = computed(() => auth.user?.email ?? '')

async function onLogout() {
  await auth.logout()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="shell">
    <!-- 桌面侧栏 -->
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5.5A1.5 1.5 0 0 1 4 15.5z" />
            <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h4.5a1.5 1.5 0 0 0 1.5-1.5z" />
          </svg>
        </span>
        <span class="brand-name">美好时光集</span>
      </div>

      <nav class="nav" aria-label="主导航">
        <RouterLink
          v-for="item in navItems"
          :key="item.key"
          :to="item.to"
          class="nav-item"
          exact-active-class="is-active"
        >
          <component :is="item.icon" :size="17" :stroke-width="1.8" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-foot">
        <RouterLink :to="{ name: 'profile' }" class="user-card" aria-label="进入我的资料">
          <UserAvatar :src="auth.avatarObjectUrl" :name="auth.user?.displayName || '时'" :size="40" />
          <div class="user-text">
            <p class="user-name">{{ auth.user?.displayName || '未登录' }}</p>
            <p class="tiny muted user-mail">{{ email }}</p>
          </div>
          <ChevronRight class="user-go" :size="16" :stroke-width="2" />
        </RouterLink>
        <button class="btn btn-ghost btn-sm logout" type="button" @click="onLogout">
          <LogOut :size="15" />
          退出登录
        </button>
      </div>
    </aside>

    <!-- 主区域 -->
    <div class="main">
      <header class="topbar">
        <div class="topbar-text">
          <h2>{{ pageTitle }}</h2>
          <p class="tiny muted">{{ todayText }}</p>
        </div>

        <div class="topbar-mobile">
          <span class="brand-mini">
            <span class="brand-mark small" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5.5A1.5 1.5 0 0 1 4 15.5z" />
                <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h4.5a1.5 1.5 0 0 0 1.5-1.5z" />
              </svg>
            </span>
            美好时光集
          </span>
          <span class="topbar-page" aria-current="page">{{ pageTitle }}</span>
          <button class="btn btn-ghost btn-icon logout-mobile" type="button" aria-label="退出登录" @click="onLogout">
            <LogOut :size="16" />
          </button>
        </div>
      </header>

      <main class="content">
        <RouterView />
      </main>
    </div>

    <!-- 移动底栏 -->
    <nav class="tabbar" aria-label="底部导航">
      <RouterLink
        v-for="item in navItems"
        :key="item.key"
        :to="item.to"
        class="tab-item"
        exact-active-class="is-active"
      >
        <component :is="item.icon" :size="19" :stroke-width="1.8" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
}

/* ---------- 侧栏 ---------- */
.sidebar {
  position: sticky;
  top: 0;
  flex: none;
  width: var(--sidebar-w);
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding: calc(24px + env(safe-area-inset-top)) 18px 20px;
  border-right: 1px solid var(--line);
  background: var(--sidebar-bg);
  backdrop-filter: blur(6px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 6px;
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

.brand-mark.small {
  width: 28px;
  height: 28px;
  border-radius: 9px;
}

.brand-name {
  font-family: var(--font-display);
  font-size: 17px;
  color: var(--ink);
  letter-spacing: 0.04em;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius);
  color: var(--ink-soft);
  font-size: 14.5px;
  border: 1px solid transparent;
  transition:
    transform 0.16s var(--ease),
    background-color 0.16s var(--ease),
    color 0.16s var(--ease),
    border-color 0.16s var(--ease);
}

.nav-item:hover {
  background: var(--surface-sunken);
  color: var(--ink);
}

.nav-item:active {
  transform: scale(0.98);
}

.nav-item.is-active {
  background: var(--clay-soft);
  border-color: var(--line-strong);
  color: var(--clay-deep);
  font-weight: 500;
}

.sidebar-foot {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface);
  color: inherit;
  transition:
    border-color 0.16s var(--ease),
    background-color 0.16s var(--ease),
    transform 0.16s var(--ease);
}

.user-card:hover {
  border-color: var(--clay);
  background: var(--clay-soft);
}

.user-card:active {
  transform: scale(0.985);
}

.user-text {
  min-width: 0;
  flex: 1;
}

.user-go {
  flex: none;
  color: var(--ink-faint);
  transition: color 0.16s var(--ease), transform 0.16s var(--ease);
}

.user-card:hover .user-go {
  color: var(--clay-deep);
  transform: translateX(2px);
}

.user-name {
  color: var(--ink);
  font-size: 14px;
  line-height: 1.4;
}

.user-mail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.logout {
  align-self: flex-start;
}

/* ---------- 主区域 ---------- */
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding: 26px 34px 14px;
}

.topbar-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.topbar-mobile {
  display: none;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.brand-mini {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-right: auto;
  min-width: 0;
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--ink);
  white-space: nowrap;
}

.topbar-page {
  flex: none;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--surface-sunken);
  border: 1px solid var(--line-soft);
  color: var(--clay-deep);
  font-size: 12px;
  line-height: 1.5;
  white-space: nowrap;
}

.logout-mobile {
  flex: none;
  width: 38px;
  height: 38px;
}

.content {
  flex: 1;
  padding: 6px 34px 40px;
  min-width: 0;
}

/* ---------- 移动底栏 ---------- */
.tabbar {
  display: none;
}

@media (max-width: 1024px) {
  .sidebar {
    display: none;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    padding: calc(12px + env(safe-area-inset-top)) 18px 10px;
    align-items: center;
    background: var(--paper);
    border-bottom: 1px solid var(--line-soft);
  }

  .topbar-text {
    display: none;
  }

  .topbar-mobile {
    display: flex;
  }

  .content {
    padding: 14px 18px calc(108px + env(safe-area-inset-bottom));
  }

  .tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: flex;
    gap: 4px;
    padding: 8px 10px calc(8px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
    background: var(--surface);
    backdrop-filter: blur(8px);
  }

  .tab-item {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 6px 4px;
    border-radius: var(--radius);
    color: var(--ink-mute);
    font-size: 11.5px;
    white-space: nowrap;
    transition: transform 0.16s var(--ease), color 0.16s var(--ease);
  }

  .tab-item:active {
    transform: scale(0.95);
  }

  .tab-item.is-active {
    color: var(--clay-deep);
    background: var(--clay-soft);
  }
}

@media (max-width: 380px) {
  .topbar {
    padding-left: 14px;
    padding-right: 14px;
  }

  .content {
    padding-left: 14px;
    padding-right: 14px;
  }

  .brand-mini {
    font-size: 15px;
    gap: 6px;
  }

  .tab-item {
    font-size: 11px;
    padding: 6px 2px;
  }
}
</style>
