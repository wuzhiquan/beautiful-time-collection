import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { AuthResult, AuthUser } from '@timebook/shared'
import { authApi } from '../api/auth'
import type {
  ChangePasswordPayload,
  LoginPayload,
  RecoveryResetPayload,
  RegisterPayload,
  UpdateProfilePayload,
} from '../api/auth'
import { onSessionExpired, setAccessToken } from '../api/client'

export type AuthStatus = 'idle' | 'loading' | 'ready'

/**
 * 认证状态。
 * access token 只存在于 API 客户端的模块内存中，刷新令牌由后端以 httpOnly cookie 维护。
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const status = ref<AuthStatus>('idle')
  /** 头像二进制经 blob 转换后的本地 object URL（需在卸载/替换时 revoke） */
  const avatarObjectUrl = ref<string | null>(null)

  const isAuthenticated = computed(() => user.value !== null)
  const displayName = computed(() => user.value?.displayName ?? '')

  function revokeAvatar() {
    if (avatarObjectUrl.value) {
      URL.revokeObjectURL(avatarObjectUrl.value)
      avatarObjectUrl.value = null
    }
  }

  /** 拉取头像二进制并生成本地预览地址；失败则回退到首字母头像 */
  async function loadAvatar(): Promise<void> {
    if (avatarObjectUrl.value) {
      URL.revokeObjectURL(avatarObjectUrl.value)
      avatarObjectUrl.value = null
    }
    const url = user.value?.avatarUrl
    if (!url) return
    try {
      const blob = await authApi.avatarBlob()
      avatarObjectUrl.value = URL.createObjectURL(blob)
    } catch {
      avatarObjectUrl.value = null
    }
  }

  function applyUser(next: AuthUser | null | undefined) {
    user.value = next ?? null
    if (next) {
      void loadAvatar()
    } else {
      revokeAvatar()
    }
  }

  function applySession(result: { accessToken: string; user: AuthUser } | null | undefined) {
    if (!result?.accessToken) return
    setAccessToken(result.accessToken)
    applyUser(result.user)
    status.value = 'ready'
  }

  function reset() {
    setAccessToken(null)
    revokeAvatar()
    user.value = null
    status.value = 'ready'
  }

  /** 应用启动时恢复会话：无 access token 时由客户端自动尝试 refresh */
  async function bootstrap(): Promise<void> {
    if (status.value === 'loading') return
    status.value = 'loading'
    try {
      const me = await authApi.me()
      applyUser(me)
    } catch {
      reset()
    } finally {
      status.value = 'ready'
    }
  }

  async function login(payload: LoginPayload): Promise<AuthUser> {
    const result = await authApi.login(payload)
    applySession(result)
    return result.user
  }

  async function register(payload: RegisterPayload): Promise<AuthUser> {
    const result = await authApi.register(payload)
    applySession(result)
    return result.user
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout()
    } catch {
      // 退出失败也要清理本地状态
    } finally {
      reset()
    }
  }

  /** 更新个人资料，返回最新用户信息 */
  async function updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
    const updated = await authApi.updateProfile(payload)
    applyUser(updated)
    return updated
  }

  /** 上传新头像（multipart），成功后自动刷新头像预览 */
  async function uploadAvatar(file: File): Promise<string> {
    const { avatarUrl } = await authApi.uploadAvatar(file)
    applyUser({ ...(user.value as AuthUser), avatarUrl })
    return avatarUrl
  }

  /** 修改密码：需先通过密保答案校验，返回新会话 */
  async function changePassword(payload: ChangePasswordPayload): Promise<AuthResult> {
    const result = await authApi.changePassword(payload)
    applySession(result)
    return result
  }

  const recovery = {
    question(email: string) {
      return authApi.recoveryQuestion(email)
    },
    reset(payload: RecoveryResetPayload) {
      return authApi.recoveryReset(payload)
    },
  }

  // 刷新失败 / 会话彻底失效时回到未登录状态
  onSessionExpired(() => {
    user.value = null
    status.value = 'ready'
  })

  return {
    user,
    status,
    avatarObjectUrl,
    isAuthenticated,
    displayName,
    bootstrap,
    login,
    register,
    logout,
    updateProfile,
    uploadAvatar,
    changePassword,
    recovery,
    reset,
  }
})
