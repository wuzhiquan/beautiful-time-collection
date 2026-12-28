import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('../layouts/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('../views/DashboardView.vue'),
        meta: { title: '看板' },
      },
      {
        path: 'entries',
        name: 'entries',
        component: () => import('../views/EntriesView.vue'),
        meta: { title: '生活记录' },
      },
      {
        path: 'calendar',
        name: 'calendar',
        component: () => import('../views/CalendarView.vue'),
        meta: { title: '日历' },
      },
      {
        path: 'memories',
        name: 'memories',
        component: () => import('../views/MemoriesView.vue'),
        meta: { title: '回忆' },
      },
      {
        path: 'important-days',
        name: 'important-days',
        component: () => import('../views/ImportantDaysView.vue'),
        meta: { title: '重要日子' },
      },
      {
        path: 'gallery',
        name: 'gallery',
        component: () => import('../views/GalleryView.vue'),
        meta: { title: '相册' },
      },
      {
        path: 'postcards',
        name: 'postcards',
        component: () => import('../views/PostcardTemplatesView.vue'),
        meta: { title: '明信片' },
      },
      {
        path: 'moods',
        name: 'moods',
        component: () => import('../views/MoodView.vue'),
        meta: { title: '心情日历' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('../views/UserCenterView.vue'),
        meta: { title: '我的' },
      },
    ],
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { guestOnly: true, title: '登录' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('../views/RegisterView.vue'),
    meta: { guestOnly: true, title: '注册' },
  },
  {
    path: '/recover',
    name: 'recover',
    component: () => import('../views/RecoverView.vue'),
    meta: { guestOnly: true, title: '找回密码' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: { name: 'dashboard' },
  },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  // 首次导航前恢复会话
  if (auth.status === 'idle') {
    await auth.bootstrap()
  }

  const requiresAuth = to.meta.requiresAuth === true
  const guestOnly = to.meta.guestOnly === true

  if (requiresAuth && !auth.isAuthenticated) {
    return {
      name: 'login',
      query: to.fullPath === '/' ? {} : { redirect: to.fullPath },
    }
  }

  if (guestOnly && auth.isAuthenticated) {
    return { name: 'dashboard' }
  }

  return true
})

router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : ''
  document.title = title ? `${title} · 美好时光集` : '美好时光集'
})

export default router
