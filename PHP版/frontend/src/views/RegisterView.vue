<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowRight, CircleAlert } from 'lucide-vue-next'
import AuthLayout from '../layouts/AuthLayout.vue'
import FormField from '../components/FormField.vue'
import { ApiError } from '../api/client'
import { useAuthStore } from '../stores/auth'
import { isEmail, validatePassword } from '../utils/validate'

const auth = useAuthStore()
const router = useRouter()

const form = ref({
  displayName: '',
  email: '',
  password: '',
  confirmPassword: '',
  securityQuestion: '',
  securityAnswer: '',
})

const errors = ref<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)

const QUESTION_PRESETS = [
  '我第一只宠物的名字？',
  '我小时候最喜欢的食物？',
  '我的母校名称？',
  '我最好的朋友是谁？',
]

function validate(): boolean {
  const next: Record<string, string> = {}

  if (!form.value.displayName.trim()) next.displayName = '请填写昵称'
  else if (form.value.displayName.trim().length > 24) next.displayName = '昵称不要太长（24 字以内）'

  if (!form.value.email.trim()) next.email = '请填写邮箱'
  else if (!isEmail(form.value.email)) next.email = '邮箱格式看起来不太对'

  const passwordError = validatePassword(form.value.password)
  if (passwordError) next.password = passwordError

  if (!form.value.confirmPassword) next.confirmPassword = '请再输入一次密码'
  else if (form.value.confirmPassword !== form.value.password) next.confirmPassword = '两次输入的密码不一致'

  if (!form.value.securityQuestion.trim()) next.securityQuestion = '请填写密保问题'
  if (!form.value.securityAnswer.trim()) next.securityAnswer = '请填写密保答案'
  else if (form.value.securityAnswer.trim().length < 2) next.securityAnswer = '密保答案至少 2 个字符'

  errors.value = next
  return Object.keys(next).length === 0
}

async function submit() {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    await auth.register({
      displayName: form.value.displayName.trim(),
      email: form.value.email.trim(),
      password: form.value.password,
      securityQuestion: form.value.securityQuestion.trim(),
      securityAnswer: form.value.securityAnswer.trim(),
    })
    await router.replace({ name: 'dashboard' })
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : '注册失败，请稍后再试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="创建你的时光集" subtitle="填写下面几项，开始收集生活里的小片段">
    <form class="auth-form" novalidate @submit.prevent="submit">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="15" />
        <span>{{ formError }}</span>
      </p>

      <FormField label="昵称" required input-id="reg-name" :error="errors.displayName">
        <input
          id="reg-name"
          v-model="form.displayName"
          class="input"
          type="text"
          autocomplete="nickname"
          placeholder="怎么称呼你"
          :aria-invalid="!!errors.displayName"
          @input="errors.displayName = ''"
        />
      </FormField>

      <FormField label="邮箱" required input-id="reg-email" :error="errors.email">
        <input
          id="reg-email"
          v-model="form.email"
          class="input"
          type="email"
          autocomplete="email"
          placeholder="you@example.com"
          :aria-invalid="!!errors.email"
          @input="errors.email = ''"
        />
      </FormField>

      <div class="field-row">
        <FormField
          label="密码"
          required
          input-id="reg-password"
          :error="errors.password"
          hint="至少 8 位，含字母和数字"
        >
          <input
            id="reg-password"
            v-model="form.password"
            class="input"
            type="password"
            autocomplete="new-password"
            placeholder="设置一个密码"
            :aria-invalid="!!errors.password"
            @input="errors.password = ''"
          />
        </FormField>

        <FormField label="确认密码" required input-id="reg-confirm" :error="errors.confirmPassword">
          <input
            id="reg-confirm"
            v-model="form.confirmPassword"
            class="input"
            type="password"
            autocomplete="new-password"
            placeholder="再输入一次"
            :aria-invalid="!!errors.confirmPassword"
            @input="errors.confirmPassword = ''"
          />
        </FormField>
      </div>

      <div class="divider">
        <span>密保信息（用于找回密码）</span>
      </div>

      <FormField
        label="密保问题"
        required
        input-id="reg-question"
        :error="errors.securityQuestion"
        hint="可以自己写，也可以从下面挑一个"
      >
        <input
          id="reg-question"
          v-model="form.securityQuestion"
          class="input"
          type="text"
          placeholder="例如：我第一只宠物的名字？"
          :aria-invalid="!!errors.securityQuestion"
          @input="errors.securityQuestion = ''"
        />
      </FormField>

      <div class="presets">
        <button
          v-for="preset in QUESTION_PRESETS"
          :key="preset"
          class="filter-chip preset"
          type="button"
          @click="form.securityQuestion = preset; errors.securityQuestion = ''"
        >
          {{ preset }}
        </button>
      </div>

      <FormField label="密保答案" required input-id="reg-answer" :error="errors.securityAnswer">
        <input
          id="reg-answer"
          v-model="form.securityAnswer"
          class="input"
          type="text"
          autocomplete="off"
          placeholder="只有你知道的答案"
          :aria-invalid="!!errors.securityAnswer"
          @input="errors.securityAnswer = ''"
        />
      </FormField>

      <button class="btn btn-primary btn-block submit" type="submit" :disabled="submitting">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '正在创建' : '创建账号' }}
        <ArrowRight v-if="!submitting" :size="16" />
      </button>
    </form>

    <template #footer>
      <p>
        已经有账号了？
        <RouterLink class="link" :to="{ name: 'login' }">去登录</RouterLink>
      </p>
    </template>
  </AuthLayout>
</template>

<style scoped>
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
  color: var(--ink-mute);
  font-size: 12.5px;
}

.divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--line-soft);
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: -6px;
}

.preset {
  font-size: 12px;
  padding: 5px 11px;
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
}

@media (max-width: 480px) {
  .field-row {
    grid-template-columns: 1fr;
    gap: 15px;
  }

  .presets {
    gap: 8px;
  }

  .preset {
    font-size: 12.5px;
    padding: 8px 12px;
  }

  .divider {
    margin-top: 4px;
  }
}
</style>
