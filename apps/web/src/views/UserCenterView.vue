<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Camera, Check, KeyRound, Loader2, Palette, ShieldQuestion, UserRound,
} from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { authApi } from '../api/auth'
import type { UpdateProfilePayload } from '../api/auth'
import { ApiError } from '../api/client'
import { useTheme } from '../composables/useTheme'
import UserAvatar from '../components/UserAvatar.vue'
import FormField from '../components/FormField.vue'
import { validatePassword, validateImageFile } from '../utils/validate'
import { formatDate } from '../utils/date'

const auth = useAuthStore()
const ui = useUiStore()
const { themes, currentTheme, setTheme } = useTheme()

type Tab = 'profile' | 'security' | 'appearance'
const activeTab = ref<Tab>('profile')

/* ============================ 资料编辑 ============================ */
const displayName = ref(auth.user?.displayName ?? '')
const avatarFile = ref<File | null>(null)
const avatarPreview = ref<string | null>(null)
const avatarError = ref('')
const editSecurity = ref(false)
const securityQuestion = ref('')
const securityAnswer = ref('')

const profileErrors = ref<Record<string, string>>({})
const profileFormError = ref('')
const savingProfile = ref(false)

/** 头像展示优先级：本地预览 > 服务器已存头像 > 无 */
const displayAvatar = computed(() => avatarPreview.value ?? auth.avatarObjectUrl)
const joinedText = computed(() => (auth.user?.createdAt ? formatDate(auth.user.createdAt) : '—'))

const fileInput = ref<HTMLInputElement | null>(null)
function pickAvatar() {
  fileInput.value?.click()
}
function onAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // 允许重复选择同一文件
  if (!file) return
  const error = validateImageFile(file)
  if (error) {
    avatarError.value = error
    return
  }
  avatarError.value = ''
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarPreview.value = URL.createObjectURL(file)
  avatarFile.value = file
}

function resetAvatarPreview() {
  if (avatarPreview.value) {
    URL.revokeObjectURL(avatarPreview.value)
    avatarPreview.value = null
  }
  avatarFile.value = null
  avatarError.value = ''
}

async function saveProfile() {
  if (savingProfile.value) return
  profileFormError.value = ''
  const errors: Record<string, string> = {}

  const name = displayName.value.trim()
  if (!name) errors.displayName = '请填写昵称'
  else if (name.length > 40) errors.displayName = '昵称过长'

  if (editSecurity.value) {
    if (!securityQuestion.value.trim()) errors.securityQuestion = '请填写密保问题'
    if (!securityAnswer.value.trim()) errors.securityAnswer = '请填写密保答案'
  }

  profileErrors.value = errors
  if (Object.keys(errors).length > 0) return

  savingProfile.value = true
  try {
    // 1) 头像优先上传（如有）
    if (avatarFile.value) {
      await auth.uploadAvatar(avatarFile.value)
      resetAvatarPreview()
    }

    // 2) 更新昵称 / 密保（如需）
    const payload: UpdateProfilePayload = { displayName: name }
    if (editSecurity.value) {
      payload.securityQuestion = securityQuestion.value.trim()
      payload.securityAnswer = securityAnswer.value.trim()
    }
    await auth.updateProfile(payload)

    displayName.value = name
    if (editSecurity.value) {
      editSecurity.value = false
      securityQuestion.value = ''
      securityAnswer.value = ''
    }
    ui.notify('资料已更新', 'success')
  } catch (error) {
    profileFormError.value = error instanceof ApiError ? error.message : '保存失败，请稍后再试'
  } finally {
    savingProfile.value = false
  }
}

/* ============================ 安全设置 ============================ */
const myQuestion = ref('')
const questionLoading = ref(false)
const questionError = ref('')

const changeAnswer = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const changeErrors = ref<Record<string, string>>({})
const changeFormError = ref('')
const changing = ref(false)
const changed = ref(false)

async function loadQuestion() {
  questionLoading.value = true
  questionError.value = ''
  try {
    const result = await authApi.getSecurityQuestion()
    myQuestion.value = result?.securityQuestion ?? ''
  } catch (error) {
    questionError.value = error instanceof ApiError ? error.message : '密保问题加载失败'
  } finally {
    questionLoading.value = false
  }
}

async function submitChangePassword() {
  if (changing.value) return
  changeFormError.value = ''
  changed.value = false
  const errors: Record<string, string> = {}

  if (!changeAnswer.value.trim()) errors.changeAnswer = '请填写密保答案'
  const passwordError = validatePassword(newPassword.value)
  if (passwordError) errors.newPassword = passwordError
  if (!confirmPassword.value) errors.confirmPassword = '请再输入一次新密码'
  else if (confirmPassword.value !== newPassword.value) errors.confirmPassword = '两次输入的密码不一致'

  changeErrors.value = errors
  if (Object.keys(errors).length > 0) return

  changing.value = true
  try {
    await auth.changePassword({
      securityAnswer: changeAnswer.value.trim(),
      newPassword: newPassword.value,
    })
    changed.value = true
    changeAnswer.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    ui.notify('密码已修改', 'success')
  } catch (error) {
    changeFormError.value = error instanceof ApiError ? error.message : '修改失败，请稍后再试'
  } finally {
    changing.value = false
  }
}

onMounted(loadQuestion)
onBeforeUnmount(() => {
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
})
</script>

<template>
  <div class="center">
    <header class="center-head">
      <h1>我的</h1>
      <p class="tiny muted">管理你的资料、头像与账号安全</p>
    </header>

    <div class="center-layout">
      <!-- 左侧：资料概览 -->
      <aside class="profile-aside card">
        <div class="avatar-wrap">
          <UserAvatar :src="displayAvatar" :name="auth.user?.displayName || '时'" :size="84" />
          <button class="avatar-edit" type="button" aria-label="更换头像" @click="pickAvatar">
            <Camera :size="16" />
          </button>
          <input ref="fileInput" type="file" accept="image/*" class="visually-hidden" @change="onAvatarChange" />
        </div>

        <p class="aside-name">{{ auth.user?.displayName || '未命名' }}</p>
        <p class="tiny muted aside-mail">{{ auth.user?.email }}</p>

        <div class="aside-meta">
          <span class="chip"><UserRound :size="13" />加入于 {{ joinedText }}</span>
        </div>

        <p v-if="avatarError" class="field-error" role="alert">{{ avatarError }}</p>
        <div v-if="avatarFile" class="avatar-pending">
          <span class="tiny muted">已选择：{{ avatarFile.name }}</span>
          <button class="link-btn" type="button" @click="resetAvatarPreview">撤销</button>
        </div>
      </aside>

      <!-- 右侧：编辑区 -->
      <section class="center-main card">
        <div class="tabs" role="tablist">
          <button
            class="tab"
            :class="{ 'is-active': activeTab === 'profile' }"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'profile'"
            @click="activeTab = 'profile'"
          >
            <UserRound :size="15" />资料编辑
          </button>
          <button
            class="tab"
            :class="{ 'is-active': activeTab === 'security' }"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'security'"
            @click="activeTab = 'security'"
          >
            <ShieldQuestion :size="15" />账号安全
          </button>
          <button
            class="tab"
            :class="{ 'is-active': activeTab === 'appearance' }"
            type="button"
            role="tab"
            :aria-selected="activeTab === 'appearance'"
            @click="activeTab = 'appearance'"
          >
            <Palette :size="15" />外观主题
          </button>
        </div>

        <!-- 资料编辑 -->
        <div v-show="activeTab === 'profile'" class="panel">
          <p v-if="profileFormError" class="form-banner" role="alert">{{ profileFormError }}</p>

          <FormField label="昵称" required input-id="uc-name" :error="profileErrors.displayName">
            <input
              id="uc-name"
              v-model="displayName"
              class="input"
              type="text"
              maxlength="40"
              placeholder="怎么称呼你？"
              :aria-invalid="!!profileErrors.displayName"
              @input="profileErrors.displayName = ''"
            />
          </FormField>

          <div class="field">
            <span class="field-label">头像</span>
            <div class="avatar-row">
              <UserAvatar :src="displayAvatar" :name="auth.user?.displayName || '时'" :size="56" />
              <div class="avatar-actions">
                <button class="btn btn-sm" type="button" @click="pickAvatar">
                  <Camera :size="14" />更换头像
                </button>
              </div>
            </div>
          </div>

          <div class="field security-toggle">
            <label class="switch-row">
              <input v-model="editSecurity" type="checkbox" />
              <span>修改密保问题</span>
            </label>
            <p class="field-hint">用于找回密码与修改密码时的身份验证。留空则不修改。</p>
          </div>

          <template v-if="editSecurity">
            <FormField label="新的密保问题" required input-id="uc-sq" :error="profileErrors.securityQuestion">
              <input
                id="uc-sq"
                v-model="securityQuestion"
                class="input"
                type="text"
                maxlength="120"
                placeholder="例如：你最喜欢的一本书是？"
                :aria-invalid="!!profileErrors.securityQuestion"
                @input="profileErrors.securityQuestion = ''"
              />
            </FormField>
            <FormField label="新的密保答案" required input-id="uc-sa" :error="profileErrors.securityAnswer">
              <input
                id="uc-sa"
                v-model="securityAnswer"
                class="input"
                type="text"
                maxlength="120"
                placeholder="输入你的答案"
                :aria-invalid="!!profileErrors.securityAnswer"
                @input="profileErrors.securityAnswer = ''"
              />
            </FormField>
          </template>

          <div class="panel-actions">
            <button class="btn btn-primary" type="button" :disabled="savingProfile" @click="saveProfile">
              <Loader2 v-if="savingProfile" class="spin" :size="15" />
              <Check v-else :size="15" />
              {{ savingProfile ? '保存中' : '保存修改' }}
            </button>
          </div>
        </div>

        <!-- 账号安全 -->
        <div v-show="activeTab === 'security'" class="panel">
          <p v-if="changeFormError" class="form-banner" role="alert">{{ changeFormError }}</p>
          <p v-if="changed" class="form-banner ok" role="status">
            <Check :size="15" />密码已经更新，下次登录请使用新密码
          </p>

          <div class="question-box">
            <span class="question-icon"><ShieldQuestion :size="16" /></span>
            <div>
              <p class="tiny muted">你的密保问题</p>
              <p v-if="questionLoading" class="tiny muted">加载中…</p>
              <p v-else-if="questionError" class="question-text">{{ questionError }}</p>
              <p v-else class="question-text">{{ myQuestion || '尚未设置' }}</p>
            </div>
          </div>

          <FormField label="密保答案" required input-id="uc-answer" :error="changeErrors.changeAnswer"
            hint="修改密码前需先验证密保答案">
            <input
              id="uc-answer"
              v-model="changeAnswer"
              class="input"
              type="text"
              autocomplete="off"
              placeholder="输入你设置的答案"
              :aria-invalid="!!changeErrors.changeAnswer"
              @input="changeErrors.changeAnswer = ''"
            />
          </FormField>

          <FormField
            label="新密码"
            required
            input-id="uc-pwd"
            :error="changeErrors.newPassword"
            hint="至少 8 位，含字母和数字"
          >
            <input
              id="uc-pwd"
              v-model="newPassword"
              class="input"
              type="password"
              autocomplete="new-password"
              placeholder="设置一个新的密码"
              :aria-invalid="!!changeErrors.newPassword"
              @input="changeErrors.newPassword = ''"
            />
          </FormField>

          <FormField label="确认新密码" required input-id="uc-confirm" :error="changeErrors.confirmPassword">
            <input
              id="uc-confirm"
              v-model="confirmPassword"
              class="input"
              type="password"
              autocomplete="new-password"
              placeholder="再输入一次"
              :aria-invalid="!!changeErrors.confirmPassword"
              @input="changeErrors.confirmPassword = ''"
            />
          </FormField>

          <div class="panel-actions">
            <button class="btn btn-primary" type="button" :disabled="changing" @click="submitChangePassword">
              <Loader2 v-if="changing" class="spin" :size="15" />
              <KeyRound v-else :size="15" />
              {{ changing ? '修改中' : '修改密码' }}
            </button>
          </div>
        </div>

        <!-- 外观主题 -->
        <div v-show="activeTab === 'appearance'" class="panel">
          <p class="field-hint">
            选择一套配色，整站界面会即时换肤。设置保存在本设备浏览器中，下次访问自动生效。
          </p>

          <div class="theme-grid">
            <button
              v-for="t in themes"
              :key="t.id"
              class="theme-card"
              :class="{ 'is-active': currentTheme === t.id }"
              type="button"
              :aria-pressed="currentTheme === t.id"
              @click="setTheme(t.id)"
            >
              <span class="theme-preview" :style="{ background: t.paper }">
                <span class="theme-dot" :style="{ background: t.accent }"></span>
              </span>
              <span class="theme-name">{{ t.name }}</span>
              <span class="theme-desc">{{ t.desc }}</span>
              <span v-if="currentTheme === t.id" class="theme-check"><Check :size="14" /></span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.center {
  max-width: 920px;
  margin: 0 auto;
}

.center-head {
  margin-bottom: 20px;
}

.center-head h1 {
  font-size: 26px;
}

.center-layout {
  display: grid;
  grid-template-columns: 268px 1fr;
  gap: 20px;
  align-items: start;
}

/* ---------- 左侧概览 ---------- */
.profile-aside {
  padding: 26px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  position: sticky;
  top: 18px;
}

.avatar-wrap {
  position: relative;
  margin-bottom: 6px;
}

.avatar-edit {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 2px solid var(--surface);
  background: var(--clay);
  color: #fff8f2;
  cursor: pointer;
  transition: background-color 0.16s var(--ease), transform 0.16s var(--ease);
}

.avatar-edit:hover {
  background: var(--clay-deep);
}

.avatar-edit:active {
  transform: scale(0.92);
}

.aside-name {
  color: var(--ink);
  font-family: var(--font-display);
  font-size: 19px;
  margin-top: 4px;
}

.aside-mail {
  word-break: break-all;
}

.aside-meta {
  margin-top: 4px;
}

.avatar-pending {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

/* ---------- 右侧编辑 ---------- */
.center-main {
  padding: 8px 4px 18px;
  overflow: hidden;
}

.tabs {
  display: flex;
  gap: 4px;
  padding: 10px 16px 0;
  border-bottom: 1px solid var(--line-soft);
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  border: none;
  background: transparent;
  color: var(--ink-soft);
  font-size: 14.5px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  transition: color 0.16s var(--ease), border-color 0.16s var(--ease);
}

.tab:hover {
  color: var(--ink);
}

.tab.is-active {
  color: var(--clay-deep);
  border-bottom-color: var(--clay);
  font-weight: 500;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px 24px 4px;
}

.avatar-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.avatar-actions {
  display: flex;
  gap: 8px;
}

.security-toggle {
  border-top: 1px dashed var(--line);
  padding-top: 14px;
}

.switch-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: var(--ink);
  font-size: 14px;
}

.switch-row input {
  width: 16px;
  height: 16px;
  accent-color: var(--clay);
  cursor: pointer;
}

.panel-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

/* ---------- 外观主题 ---------- */
.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}

.theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
  text-align: left;
  transition:
    border-color 0.16s var(--ease),
    box-shadow 0.16s var(--ease),
    transform 0.16s var(--ease);
}

.theme-card:hover {
  border-color: var(--clay);
  transform: translateY(-2px);
}

.theme-card.is-active {
  border-color: var(--clay);
  box-shadow: var(--clay-ring);
}

.theme-preview {
  height: 58px;
  border-radius: 9px;
  border: 1px solid rgba(0, 0, 0, 0.05);
  display: grid;
  place-items: center;
}

.theme-dot {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  box-shadow: 0 2px 7px rgba(0, 0, 0, 0.2);
}

.theme-name {
  font-size: 14px;
  color: var(--ink);
  font-weight: 500;
}

.theme-desc {
  font-size: 12px;
  color: var(--ink-mute);
  line-height: 1.5;
}

.theme-check {
  position: absolute;
  top: 9px;
  right: 9px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--clay);
  color: #fff8f2;
}

/* ---------- 通用 ---------- */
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

.form-banner.ok {
  border-color: #c6d8c3;
  background: #eef4ec;
  color: #4d6b4c;
}

.spin {
  animation: spin 0.7s linear infinite;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.link-btn {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  color: var(--clay-deep);
  font-size: 13px;
  font-weight: 500;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 响应式 ---------- */
@media (max-width: 760px) {
  .center-layout {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  /* 概览卡改为紧凑横排：左头像、右昵称/邮箱/加入时间 */
  .profile-aside {
    position: static;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    justify-items: start;
    text-align: left;
    gap: 3px 14px;
    padding: 16px;
  }

  .avatar-wrap {
    grid-row: span 3;
    margin-bottom: 0;
  }

  .aside-name {
    margin-top: 0;
    font-size: 17px;
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  .aside-mail {
    color: var(--ink-mute);
  }

  .aside-meta {
    margin-top: 2px;
  }

  .profile-aside > .field-error,
  .profile-aside > .avatar-pending {
    grid-column: 1 / -1;
  }

  .avatar-edit {
    width: 34px;
    height: 34px;
  }

  .center-head {
    margin-bottom: 14px;
  }

  .center-head h1 {
    font-size: 22px;
  }

  .center-main {
    padding: 6px 0 14px;
  }

  /* 三个标签等分一行，不折行 */
  .tabs {
    padding: 4px 8px 0;
    gap: 0;
  }

  .tab {
    flex: 1 1 0;
    justify-content: center;
    min-width: 0;
    padding: 11px 4px;
    gap: 4px;
    font-size: 13.5px;
    white-space: nowrap;
  }

  .tab :deep(svg) {
    flex: none;
  }

  .panel {
    padding: 16px 16px 2px;
    gap: 14px;
  }

  .avatar-row {
    gap: 12px;
  }

  .switch-row {
    padding: 6px 0;
    font-size: 14.5px;
  }

  .switch-row input {
    width: 20px;
    height: 20px;
    flex: none;
  }

  .panel-actions .btn {
    flex: 1 1 100%;
    justify-content: center;
    padding-top: 11px;
    padding-bottom: 11px;
  }

  .question-box {
    padding: 11px 12px;
  }

  .theme-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .theme-card {
    padding: 10px;
    gap: 5px;
  }

  .theme-preview {
    height: 46px;
  }

  .theme-desc {
    font-size: 11.5px;
  }
}

@media (max-width: 360px) {
  .tab {
    font-size: 12.5px;
    padding: 11px 2px;
    gap: 3px;
  }

  .tab :deep(svg) {
    width: 14px;
    height: 14px;
  }
}
</style>
