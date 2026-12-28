<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowRight, CircleAlert } from 'lucide-vue-next'
import AuthLayout from '../layouts/AuthLayout.vue'
import FormField from '../components/FormField.vue'
import { ApiError } from '../api/client'
import { useAuthStore } from '../stores/auth'
import { isEmail } from '../utils/validate'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = ref({ email: '', password: '' })
const errors = ref<{ email?: string; password?: string }>({})
const formError = ref('')
const submitting = ref(false)

function validate(): boolean {
  const next: { email?: string; password?: string } = {}
  if (!form.value.email.trim()) next.email = '请填写邮箱'
  else if (!isEmail(form.value.email)) next.email = '邮箱格式看起来不太对'
  if (!form.value.password) next.password = '请填写密码'
  errors.value = next
  return Object.keys(next).length === 0
}

async function submit() {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    await auth.login({ email: form.value.email.trim(), password: form.value.password })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect)
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : '登录失败，请稍后再试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="欢迎回来" subtitle="登录后可继续记录你的美好时光">
    <form class="auth-form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="15" />
        <span>{{ formError }}</span>
      </p>

      <FormField label="邮箱" required input-id="login-email" :error="errors.email">
        <input
          id="login-email"
          v-model="form.email"
          class="input"
          type="email"
          autocomplete="email"
          placeholder="you@example.com"
          :aria-invalid="!!errors.email"
          @input="errors.email = ''"
        />
      </FormField>

      <FormField label="密码" required input-id="login-password" :error="errors.password">
        <input
          id="login-password"
          v-model="form.password"
          class="input"
          type="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          :aria-invalid="!!errors.password"
          @input="errors.password = ''"
        />
      </FormField>

      <button class="btn btn-primary btn-block submit" type="submit" :disabled="submitting">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '正在登录' : '登录' }}
        <ArrowRight v-if="!submitting" :size="16" />
      </button>
    </form>

    <template #footer>
      <p>
        还没有账号？
        <RouterLink class="link" :to="{ name: 'register' }">注册一个</RouterLink>
      </p>
      <p class="tiny">
        忘记密码？
        <RouterLink class="link" :to="{ name: 'recover' }">用密保问题找回</RouterLink>
      </p>
    </template>
  </AuthLayout>
</template>

<style scoped>
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border-radius: var(--radius);
  border: 1px solid #e6cdc4;
  background: var(--danger-soft);
  color: #8f3a26;
  font-size: 13.5px;
}

.submit {
  margin-top: 4px;
  padding: 11px 16px;
}

.link {
  color: var(--clay-deep);
  font-weight: 500;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.35);
  transition: border-color 0.16s var(--ease);
}

.link:hover {
  border-color: var(--clay-deep);
}

p + p {
  margin-top: 6px;
}
</style>
