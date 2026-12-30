<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowRight, CircleAlert, KeyRound, ShieldCheck } from 'lucide-vue-next'
import AuthLayout from '../layouts/AuthLayout.vue'
import FormField from '../components/FormField.vue'
import { ApiError } from '../api/client'
import { useAuthStore } from '../stores/auth'
import { isEmail, validatePassword } from '../utils/validate'

type Step = 'email' | 'answer' | 'done'

const auth = useAuthStore()
const router = useRouter()

const step = ref<Step>('email')
const email = ref('')
const question = ref('')
const answer = ref('')
const newPassword = ref('')
const confirmPassword = ref('')

const errors = ref<Record<string, string>>({})
const formError = ref('')
const submitting = ref(false)

const subtitle = computed(() => {
  if (step.value === 'answer') return '回答密保问题后即可设置新密码'
  if (step.value === 'done') return '密码已经更新，可以用新密码登录了'
  return '先用注册时的邮箱找到你的密保问题'
})

async function findQuestion() {
  if (submitting.value) return
  formError.value = ''
  errors.value = {}

  if (!email.value.trim()) {
    errors.value = { email: '请填写邮箱' }
    return
  }
  if (!isEmail(email.value)) {
    errors.value = { email: '邮箱格式看起来不太对' }
    return
  }

  submitting.value = true
  try {
    const result = await auth.recovery.question(email.value.trim())
    question.value = result?.securityQuestion ?? ''
    if (!question.value) {
      formError.value = '没有找到这个邮箱对应的密保问题'
      return
    }
    step.value = 'answer'
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : '查询失败，请稍后再试'
  } finally {
    submitting.value = false
  }
}

async function resetPassword() {
  if (submitting.value) return
  formError.value = ''
  const next: Record<string, string> = {}

  if (!answer.value.trim()) next.answer = '请填写密保答案'
  const passwordError = validatePassword(newPassword.value)
  if (passwordError) next.password = passwordError
  if (!confirmPassword.value) next.confirm = '请再输入一次新密码'
  else if (confirmPassword.value !== newPassword.value) next.confirm = '两次输入的密码不一致'

  errors.value = next
  if (Object.keys(next).length > 0) return

  submitting.value = true
  try {
    await auth.recovery.reset({
      email: email.value.trim(),
      securityAnswer: answer.value.trim(),
      newPassword: newPassword.value,
    })
    step.value = 'done'
  } catch (error) {
    formError.value = error instanceof ApiError ? error.message : '重置失败，请稍后再试'
  } finally {
    submitting.value = false
  }
}

function restart() {
  step.value = 'email'
  answer.value = ''
  newPassword.value = ''
  confirmPassword.value = ''
  errors.value = {}
  formError.value = ''
}
</script>

<template>
  <AuthLayout :title="step === 'done' ? '密码已重置' : '找回密码'" :subtitle="subtitle">
    <!-- 第一步：邮箱查密保问题 -->
    <form v-if="step === 'email'" class="auth-form" novalidate @submit.prevent="findQuestion">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="15" />
        <span>{{ formError }}</span>
      </p>

      <FormField label="注册邮箱" required input-id="rc-email" :error="errors.email">
        <input
          id="rc-email"
          v-model="email"
          class="input"
          type="email"
          autocomplete="email"
          placeholder="you@example.com"
          :aria-invalid="!!errors.email"
          @input="errors.email = ''"
        />
      </FormField>

      <button class="btn btn-primary btn-block submit" type="submit" :disabled="submitting">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '正在查找' : '下一步' }}
        <ArrowRight v-if="!submitting" :size="16" />
      </button>
    </form>

    <!-- 第二步：回答问题 + 新密码 -->
    <form v-else-if="step === 'answer'" class="auth-form" novalidate @submit.prevent="resetPassword">
      <p v-if="formError" class="form-banner" role="alert">
        <CircleAlert :size="15" />
        <span>{{ formError }}</span>
      </p>

      <div class="question-box">
        <span class="question-icon"><ShieldCheck :size="16" /></span>
        <div>
          <p class="tiny muted">你的密保问题</p>
          <p class="question-text">{{ question }}</p>
        </div>
      </div>

      <FormField label="密保答案" required input-id="rc-answer" :error="errors.answer">
        <input
          id="rc-answer"
          v-model="answer"
          class="input"
          type="text"
          autocomplete="off"
          placeholder="输入当时的答案"
          :aria-invalid="!!errors.answer"
          @input="errors.answer = ''"
        />
      </FormField>

      <FormField
        label="新密码"
        required
        input-id="rc-password"
        :error="errors.password"
        hint="至少 8 位，含字母和数字"
      >
        <input
          id="rc-password"
          v-model="newPassword"
          class="input"
          type="password"
          autocomplete="new-password"
          placeholder="设置一个新的密码"
          :aria-invalid="!!errors.password"
          @input="errors.password = ''"
        />
      </FormField>

      <FormField label="确认新密码" required input-id="rc-confirm" :error="errors.confirm">
        <input
          id="rc-confirm"
          v-model="confirmPassword"
          class="input"
          type="password"
          autocomplete="new-password"
          placeholder="再输入一次"
          :aria-invalid="!!errors.confirm"
          @input="errors.confirm = ''"
        />
      </FormField>

      <div class="actions">
        <button class="btn btn-ghost" type="button" :disabled="submitting" @click="restart">换个邮箱</button>
        <button class="btn btn-primary submit" type="submit" :disabled="submitting">
          <span v-if="submitting" class="spinner" />
          {{ submitting ? '正在重置' : '重置密码' }}
          <KeyRound v-if="!submitting" :size="15" />
        </button>
      </div>
    </form>

    <!-- 完成 -->
    <div v-else class="done">
      <span class="done-icon"><ShieldCheck :size="22" :stroke-width="1.7" /></span>
      <p class="done-text">密码已经更新，用新密码登录吧。</p>
      <button class="btn btn-primary btn-block" type="button" @click="router.replace({ name: 'login' })">
        去登录
        <ArrowRight :size="16" />
      </button>
    </div>

    <template #footer>
      <p v-if="step !== 'done'">
        想起密码了？
        <RouterLink class="link" :to="{ name: 'login' }">返回登录</RouterLink>
      </p>
      <p v-else class="tiny">
        想重新填一次？
        <button class="link link-btn" type="button" @click="restart">再走一遍流程</button>
      </p>
    </template>
  </AuthLayout>
</template>

<style scoped>
.auth-form,
.done {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.question-box {
  display: flex;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--surface-sunken);
}

.question-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 9px;
  background: var(--clay-soft);
  color: var(--clay-deep);
}

.question-text {
  color: var(--ink);
  font-size: 14.5px;
}

.actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.submit {
  padding: 11px 16px;
}

.done {
  align-items: center;
  text-align: center;
  padding: 6px 0 2px;
}

.done-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: #eef4ec;
  border: 1px solid #c6d8c3;
  color: #4d6b4c;
}

.done-text {
  color: var(--ink-soft);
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

.link {
  color: var(--clay-deep);
  font-weight: 500;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.35);
}

.link-btn {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
}

@media (max-width: 480px) {
  .question-box {
    padding: 11px 12px;
  }

  .actions {
    flex-direction: column-reverse;
    gap: 8px;
  }

  .actions .btn {
    width: 100%;
    justify-content: center;
    padding-top: 11px;
    padding-bottom: 11px;
  }
}
</style>
