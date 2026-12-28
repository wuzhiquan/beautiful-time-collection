import { MOODS } from '@timebook/shared'
import type { Mood } from '@timebook/shared'
import type { Component } from 'vue'
import { CloudDrizzle, CloudRain, Leaf, Meh, Sun } from 'lucide-vue-next'

export interface MoodMeta {
  value: Mood
  label: string
  icon: Component
  color: string
  soft: string
  border: string
}

export const MOOD_META: Record<Mood, MoodMeta> = {
  JOYFUL: { value: 'JOYFUL', label: '开心', icon: Sun, color: '#b8802c', soft: '#faeed6', border: '#e8d3a9' },
  CALM: { value: 'CALM', label: '平静', icon: Leaf, color: '#5d7a5c', soft: '#e6efe3', border: '#c3d6c1' },
  NEUTRAL: { value: 'NEUTRAL', label: '一般', icon: Meh, color: '#7a7067', soft: '#efeae2', border: '#d9d0c4' },
  LOW: { value: 'LOW', label: '低落', icon: CloudDrizzle, color: '#8d6f68', soft: '#f2e5e1', border: '#dfc5bd' },
  SAD: { value: 'SAD', label: '难过', icon: CloudRain, color: '#5f7280', soft: '#e4ebef', border: '#c0d0da' },
}

export const MOOD_LIST: MoodMeta[] = MOODS.map((mood) => MOOD_META[mood])

export function moodMeta(mood: Mood | string | null | undefined): MoodMeta {
  return MOOD_META[(mood ?? 'NEUTRAL') as Mood] ?? MOOD_META.NEUTRAL
}

/** 心情分布：把统计补全成 5 项并按 MOODS 顺序排列 */
export function normalizeMoodStats(
  stats: Array<{ mood: Mood; count: number }> | null | undefined,
): Array<{ mood: Mood; count: number; meta: MoodMeta }> {
  const map = new Map<Mood, number>()
  for (const item of stats ?? []) {
    map.set(item.mood, (map.get(item.mood) ?? 0) + item.count)
  }
  return MOODS.map((mood) => ({ mood, count: map.get(mood) ?? 0, meta: MOOD_META[mood] }))
}
