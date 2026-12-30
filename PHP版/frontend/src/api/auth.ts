import type { AuthResult, AuthUser } from '@timebook/shared'
import { api } from './client'

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  displayName: string
  email: string
  password: string
  securityQuestion: string
  securityAnswer: string
}

export interface RecoveryQuestionResult {
  email: string
  securityQuestion: string
}

export interface RecoveryResetPayload {
  email: string
  securityAnswer: string
  newPassword: string
}

export interface UpdateProfilePayload {
  displayName?: string
  /** 仅传 null 表示移除头像；头像上传走 uploadAvatar */
  avatarUrl?: string | null
  securityQuestion?: string
  securityAnswer?: string
  /** 明信片模板 id（前端模板库中的某个 id） */
  postcardTemplate?: string
  /** 明信片底部 tips 文案 */
  postcardTips?: string
}

export interface ChangePasswordPayload {
  securityAnswer: string
  newPassword: string
}

export const authApi = {
  login(payload: LoginPayload): Promise<AuthResult> {
    return api.post<AuthResult>('/auth/login', payload)
  },

  register(payload: RegisterPayload): Promise<AuthResult> {
    return api.post<AuthResult>('/auth/register', {
      email: payload.email,
      displayName: payload.displayName,
      password: payload.password,
      securityQuestion: payload.securityQuestion,
      securityAnswer: payload.securityAnswer,
    })
  },

  /** 用 cookie 中的 refresh token 换取新的 access token */
  refresh(): Promise<{ accessToken: string }> {
    return api.post<{ accessToken: string }>('/auth/refresh', undefined)
  },

  logout(): Promise<unknown> {
    return api.post<unknown>('/auth/logout')
  },

  me(): Promise<AuthUser> {
    return api.get<AuthUser>('/auth/me')
  },

  /** 更新个人资料（昵称 / 移除头像 / 修改密保） */
  updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
    return api.patch<AuthUser>('/auth/profile', payload)
  },

  /** 获取当前用户自己的密保问题（用于修改密码校验） */
  getSecurityQuestion(): Promise<{ securityQuestion: string }> {
    return api.get<{ securityQuestion: string }>('/auth/security-question')
  },

  /** 修改密码：需先通过密保答案校验 */
  changePassword(payload: ChangePasswordPayload): Promise<AuthResult> {
    return api.post<AuthResult>('/auth/password', payload)
  },

  /** 上传头像（multipart/form-data，字段名 avatar） */
  uploadAvatar(file: File): Promise<{ avatarUrl: string; mimeType: string }> {
    const form = new FormData()
    form.append('avatar', file, file.name)
    return api.form<{ avatarUrl: string; mimeType: string }>('/auth/avatar', form, 'POST')
  },

  /** 带认证的二进制头像 */
  avatarBlob(): Promise<Blob> {
    return api.blob('/auth/avatar')
  },

  recoveryQuestion(email: string): Promise<RecoveryQuestionResult> {
    return api.post<RecoveryQuestionResult>('/auth/recovery/question', { email })
  },

  recoveryReset(payload: RecoveryResetPayload): Promise<{ success?: boolean }> {
    return api.post<{ success?: boolean }>('/auth/recovery/reset', {
      email: payload.email,
      securityAnswer: payload.securityAnswer,
      newPassword: payload.newPassword,
    })
  },
}
