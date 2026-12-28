import type { EventPriority } from '@timebook/shared'

export interface PriorityMeta {
  value: EventPriority
  label: string
  color: string
  soft: string
  border: string
}

export const PRIORITY_META: Record<EventPriority, PriorityMeta> = {
  HIGH: { value: 'HIGH', label: '重要', color: '#a8502f', soft: '#f7e2d8', border: '#e3bda9' },
  MEDIUM: { value: 'MEDIUM', label: '一般', color: '#a97f28', soft: '#f8eed6', border: '#e5d3a6' },
  LOW: { value: 'LOW', label: '随手记', color: '#5f7a5f', soft: '#e8efe6', border: '#c4d6c2' },
}

export const PRIORITY_LIST: PriorityMeta[] = [PRIORITY_META.HIGH, PRIORITY_META.MEDIUM, PRIORITY_META.LOW]

export function priorityMeta(priority: EventPriority | string | null | undefined): PriorityMeta {
  return PRIORITY_META[(priority ?? 'MEDIUM') as EventPriority] ?? PRIORITY_META.MEDIUM
}

export const EVENT_CATEGORIES = ['生日', '纪念日', '旅行', '家人', '工作', '健康', '学习', '其他']
