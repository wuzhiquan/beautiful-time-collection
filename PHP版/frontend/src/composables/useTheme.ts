/**
 * 换肤（主题）系统
 * - 主题通过覆盖 :root 的 CSS 变量实现，定义在 global.css 的 [data-theme="..."] 中
 * - 当前主题保存在 localStorage，初始化时挂在 <html data-theme> 上，避免首屏闪烁
 */
import { ref } from 'vue'

export interface ThemePreset {
  id: string
  /** 主题名（中文） */
  name: string
  /** 一句话描述 */
  desc: string
  /** 色卡预览：纸张底色 */
  paper: string
  /** 色卡预览：主色 */
  accent: string
}

export const THEMES: ThemePreset[] = [
  {
    id: 'terracotta',
    name: '暖陶土',
    desc: '温润的陶土橙，原汁原味的纸张感',
    paper: '#f6f2ea',
    accent: '#c96f4a',
  },
  {
    id: 'mocha',
    name: '黛紫',
    desc: '沉静的黛紫，雅致而有余韵',
    paper: '#f3f0f2',
    accent: '#6b4a6b',
  },
  {
    id: 'indigo',
    name: '黛蓝',
    desc: '沉静的雾蓝，理性而温柔',
    paper: '#eef1f6',
    accent: '#5b7aa8',
  },
  {
    id: 'blush',
    name: '暮粉',
    desc: '柔和的豆沙粉，温暖而治愈',
    paper: '#f7f0ef',
    accent: '#b3747c',
  },
  {
    id: 'forest',
    name: '墨绿',
    desc: '深邃的森林绿，沉稳有质感',
    paper: '#eef2ec',
    accent: '#5f8a6b',
  },
]

const STORAGE_KEY = 'timebook:theme'
const DEFAULT_THEME = 'terracotta'

const currentTheme = ref<string>(DEFAULT_THEME)

function resolveTheme(id: string): ThemePreset {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

export function applyTheme(id: string): void {
  const theme = resolveTheme(id)
  document.documentElement.setAttribute('data-theme', theme.id)
  currentTheme.value = theme.id
  try {
    localStorage.setItem(STORAGE_KEY, theme.id)
  } catch {
    /* localStorage 不可用时静默降级 */
  }
}

/** 在应用挂载前调用，避免首屏闪烁 */
export function initTheme(): void {
  let id = DEFAULT_THEME
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && THEMES.some((t) => t.id === saved)) id = saved
  } catch {
    /* 忽略 */
  }
  applyTheme(id)
}

export function useTheme() {
  return {
    themes: THEMES,
    currentTheme,
    setTheme: applyTheme,
  }
}
