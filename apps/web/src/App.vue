<script setup lang="ts">
import { watch } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import ToastHost from './components/ToastHost.vue'
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
const router = useRouter()

// 会话中途失效（refresh 失败）时，把用户送回登录页
watch(
  () => auth.isAuthenticated,
  (authed) => {
    const current = router.currentRoute.value
    if (!authed && current.meta.requiresAuth === true) {
      router.replace({ name: 'login', query: { redirect: current.fullPath } })
    }
  },
)
</script>

<template>
  <RouterView />
  <ToastHost />
</template>
