import { z } from 'zod'

const emailField = z
  .string({ message: '邮箱不能为空' })
  .trim()
  .min(1, '邮箱不能为空')
  .max(160, '邮箱过长')
  .pipe(z.email('邮箱格式不正确'))

const passwordField = z
  .string({ message: '密码不能为空' })
  .min(8, '密码至少 8 位')
  .max(128, '密码过长')

export const registerSchema = z.object({
  email: emailField,
  displayName: z.string({ message: '昵称不能为空' }).trim().min(1, '昵称不能为空').max(40, '昵称过长'),
  password: passwordField,
  securityQuestion: z.string({ message: '密保问题不能为空' }).trim().min(1, '密保问题不能为空').max(120, '密保问题过长'),
  securityAnswer: z.string({ message: '密保答案不能为空' }).trim().min(1, '密保答案不能为空').max(120, '密保答案过长'),
})

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ message: '密码不能为空' }).min(1, '密码不能为空').max(128, '密码过长'),
})

export const recoveryQuestionSchema = z.object({
  email: emailField,
})

export const recoveryResetSchema = z.object({
  email: emailField,
  securityAnswer: z.string({ message: '密保答案不能为空' }).trim().min(1, '密保答案不能为空').max(120, '密保答案过长'),
  newPassword: passwordField,
})

export const updateProfileSchema = z.object({
  displayName: z.string({ message: '昵称不能为空' }).trim().min(1, '昵称不能为空').max(40, '昵称过长').optional(),
  /** 仅允许置空（移除头像）；真正的头像写入由 /avatar 上传接口负责，这里不接受任意字符串 */
  avatarUrl: z.string().max(200, '头像标识过长').nullable().optional(),
  securityQuestion: z.string({ message: '密保问题不能为空' }).trim().min(1, '密保问题不能为空').max(120, '密保问题过长').optional(),
  securityAnswer: z.string({ message: '密保答案不能为空' }).trim().min(1, '密保答案不能为空').max(120, '密保答案过长').optional(),
  /** 明信片模板 id（前端模板库中的某个 id） */
  postcardTemplate: z.string({ message: '模板标识不能为空' }).trim().min(1, '模板标识不能为空').max(40, '模板标识过长').optional(),
  /** 明信片底部 tips 文案，允许为空（空字符串表示隐藏底部 tips） */
  postcardTips: z.string().max(60, '文案过长（最多 60 字）').optional(),
})

export const changePasswordSchema = z.object({
  securityAnswer: z.string({ message: '密保答案不能为空' }).trim().min(1, '密保答案不能为空').max(120, '密保答案过长'),
  newPassword: passwordField,
})

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type RecoveryQuestionInput = z.infer<typeof recoveryQuestionSchema>
export type RecoveryResetInput = z.infer<typeof recoveryResetSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
