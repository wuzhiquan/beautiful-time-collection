/**
 * 明信片模板库。
 *
 * 模板由「朝向(orientation) + 布局(layout) + 配色(palette) + 可选底图(bgImage) + 装饰母题(motif)」组成。
 * 部分横版模板使用从网上下载的实景/纹理图片作为底图（assets/bg-*.jpg），
 * 其余为纯 CSS/SVG 实现，从而保证正文与图片在每种模板里的位置严格一致。
 *
 * 用户在「明信片」页面选择其中一套作为账号默认模板，并填写底部 tips 文案；
 * 导出明信片的「拼图」选项会渲染该模板。
 */

import bgCastle from './assets/bg-castle.jpg'
import bgForest from './assets/bg-forest.jpg'
import bgHighland from './assets/bg-highland.jpg'
import bgPaper from './assets/bg-paper.jpg'
import bgPoppy from './assets/bg-poppy.jpg'
import bgSea from './assets/bg-sea.jpg'

export type PostcardOrientation = 'portrait' | 'landscape'

export type PostcardLayout =
  | 'photo-top' // 图片在上方，文字在下（竖版）
  | 'photo-left' // 图片在左侧竖排，文字在右（竖版）
  | 'grid' // 2×2 图片网格 + 文字（竖版）
  | 'split' // 左文右图（竖版/横版通用）
  | 'frame' // 单图居中带边框（竖版）
  | 'banner' // 顶部整幅图片 banner（横竖通用）
  | 'classic' // 经典横版：左文右图，右上角贴邮票
  | 'scene' // 满幅底图 + 下半透明白色内容面板（横版）
  | 'tall-left' // 左侧竖幅大图（2:3），右侧文字（竖版，适合竖拍照片）
  | 'tall-duo' // 两张竖幅照片（3:4）并排，下方文字（竖版，适合竖拍照片）

export type PostcardMotif =
  | 'none'
  | 'tape' // 胶带
  | 'lines' // 横条纹（信笺）
  | 'stamp' // 邮票/邮戳
  | 'corner' // 角标
  | 'border' // 描边
  | 'wave' // 波浪
  | 'dots' // 圆点
  | 'frame' // 细框

export interface PostcardPalette {
  /** 卡片背景（可为渐变） */
  bg: string
  /** 导出时卡片外部的纯色兜底（避免白边） */
  bgPlain: string
  /** 主文字色 */
  ink: string
  /** 次要文字色 */
  inkSoft: string
  /** 强调色（日期 / 心情 / 装饰） */
  accent: string
  /** 分隔线 / 边框色 */
  line: string
  /** 底部 tips 文字色 */
  footer: string
}

export interface PostcardTemplate {
  id: string
  name: string
  description: string
  orientation: PostcardOrientation
  layout: PostcardLayout
  motif: PostcardMotif
  palette: PostcardPalette
  /** 底图（从网上下载的实景/纹理图），渲染时叠加 bgOverlay 提升文字可读性 */
  bgImage?: string
  /** 底图上的遮罩颜色（rgba），缺省为浅色纸面遮罩 */
  bgOverlay?: string
}

export const DEFAULT_POSTCARD_TEMPLATE = 'kraft'
export const DEFAULT_POSTCARD_TIPS = '美好时光集 · 留住此刻'

export const POSTCARD_TEMPLATES: PostcardTemplate[] = [
  /* ---------------- 竖版 ---------------- */
  {
    id: 'kraft',
    name: '牛皮纸',
    description: '温暖的原木牛皮纸质感，适合日常随手记',
    orientation: 'portrait',
    layout: 'photo-top',
    motif: 'tape',
    palette: {
      bg: 'linear-gradient(160deg, #e9dcc3 0%, #ddcaa6 100%)',
      bgPlain: '#e2d3b4',
      ink: '#3f3322',
      inkSoft: '#6b5a3e',
      accent: '#a9703f',
      line: '#c9b388',
      footer: '#7a6647',
    },
  },
  {
    id: 'letter',
    name: '信笺',
    description: '横条纹信纸，像写一封寄给未来的信',
    orientation: 'portrait',
    layout: 'photo-top',
    motif: 'lines',
    palette: {
      bg: '#fbf6ea',
      bgPlain: '#fbf6ea',
      ink: '#33301f',
      inkSoft: '#6e6647',
      accent: '#b07d3e',
      line: '#e7ddc4',
      footer: '#9c8a5f',
    },
  },
  {
    id: 'travel',
    name: '旅行手账',
    description: '清新的蓝绿调，配上邮戳更出片',
    orientation: 'portrait',
    layout: 'split',
    motif: 'stamp',
    palette: {
      bg: 'linear-gradient(155deg, #eef6f3 0%, #dcebe6 100%)',
      bgPlain: '#e6f1ec',
      ink: '#22332f',
      inkSoft: '#4f6a62',
      accent: '#2f8071',
      line: '#bfddd4',
      footer: '#3d6a5f',
    },
  },
  {
    id: 'minimal',
    name: '极简留白',
    description: '干净的白底，把注意力留给文字与照片',
    orientation: 'portrait',
    layout: 'photo-top',
    motif: 'none',
    palette: {
      bg: '#ffffff',
      bgPlain: '#ffffff',
      ink: '#2b2b2b',
      inkSoft: '#6a6a6a',
      accent: '#444444',
      line: '#e6e6e6',
      footer: '#9a9a9a',
    },
  },
  {
    id: 'watercolor',
    name: '水彩晕染',
    description: '柔和的粉彩渐变，温柔记录好心情',
    orientation: 'portrait',
    layout: 'frame',
    motif: 'border',
    palette: {
      bg: 'linear-gradient(150deg, #fde7ee 0%, #e7eefb 55%, #eafaf0 100%)',
      bgPlain: '#f3e9f2',
      ink: '#4a3b46',
      inkSoft: '#7e6b78',
      accent: '#d28aa6',
      line: '#e6cdd9',
      footer: '#a07d92',
    },
  },
  {
    id: 'vintage',
    name: '复古邮差',
    description: '怀旧的棕褐色调，岁月静好',
    orientation: 'portrait',
    layout: 'photo-left',
    motif: 'corner',
    palette: {
      bg: 'linear-gradient(160deg, #f3e9d6 0%, #e6d2b3 100%)',
      bgPlain: '#ecdcbf',
      ink: '#433525',
      inkSoft: '#735c3f',
      accent: '#9c6b3c',
      line: '#cbb189',
      footer: '#7c6242',
    },
  },
  {
    id: 'washi',
    name: '和风胶带',
    description: '暖红与米白，带点日系手帐味',
    orientation: 'portrait',
    layout: 'grid',
    motif: 'tape',
    palette: {
      bg: '#fbf3ea',
      bgPlain: '#fbf3ea',
      ink: '#3c2a22',
      inkSoft: '#735447',
      accent: '#c0533f',
      line: '#e7cfc2',
      footer: '#9c6c5c',
    },
  },
  {
    id: 'cream',
    name: '奶油暖阳',
    description: '奶杏色配波浪，明亮又治愈',
    orientation: 'portrait',
    layout: 'banner',
    motif: 'wave',
    palette: {
      bg: 'linear-gradient(180deg, #fff4e3 0%, #ffe9d2 100%)',
      bgPlain: '#fff0dc',
      ink: '#4a3320',
      inkSoft: '#876a4c',
      accent: '#e08a4e',
      line: '#f0d4b4',
      footer: '#a9794f',
    },
  },
  {
    id: 'forest',
    name: '森系自然',
    description: '低饱和的鼠尾草绿，安静舒服',
    orientation: 'portrait',
    layout: 'photo-left',
    motif: 'dots',
    palette: {
      bg: 'linear-gradient(160deg, #eef3ea 0%, #dde7d6 100%)',
      bgPlain: '#e7eee1',
      ink: '#2d352a',
      inkSoft: '#566150',
      accent: '#5d7d54',
      line: '#c5d3bb',
      footer: '#4f6547',
    },
  },
  {
    id: 'morandi',
    name: '莫兰迪灰',
    description: '高级灰调，克制而耐看',
    orientation: 'portrait',
    layout: 'split',
    motif: 'border',
    palette: {
      bg: 'linear-gradient(155deg, #f1efec 0%, #e4e1db 100%)',
      bgPlain: '#eae7e1',
      ink: '#33312e',
      inkSoft: '#6a665f',
      accent: '#8c8276',
      line: '#cfcac1',
      footer: '#7d766c',
    },
  },
  {
    id: 'film',
    name: '胶片记忆',
    description: '暗色胶片感，照片更突出',
    orientation: 'portrait',
    layout: 'grid',
    motif: 'frame',
    palette: {
      bg: 'linear-gradient(160deg, #2c2c30 0%, #1f1f22 100%)',
      bgPlain: '#262629',
      ink: '#f2efe9',
      inkSoft: '#b9b4ab',
      accent: '#d8a25c',
      line: '#43434a',
      footer: '#9a958c',
    },
  },
  {
    id: 'stamp',
    name: '邮票边框',
    description: '经典邮票齿孔边框，仪式感拉满',
    orientation: 'portrait',
    layout: 'frame',
    motif: 'stamp',
    palette: {
      bg: 'linear-gradient(160deg, #eaf1f8 0%, #d6e4f1 100%)',
      bgPlain: '#e1ebf5',
      ink: '#243243',
      inkSoft: '#4d6378',
      accent: '#3f6fa3',
      line: '#b6cbe2',
      footer: '#436079',
    },
  },

  /* ---------------- 横版 ---------------- */
  {
    id: 'classic',
    name: '经典横版',
    description: '左文右图的经典明信片版式，右上角贴邮票',
    orientation: 'landscape',
    layout: 'classic',
    motif: 'stamp',
    palette: {
      bg: '#fffdf8',
      bgPlain: '#fffdf8',
      ink: '#33291f',
      inkSoft: '#6d6053',
      accent: '#c96f4a',
      line: '#e3d6c2',
      footer: '#9c8f7f',
    },
  },
  {
    id: 'highland',
    name: '山野远行',
    description: '高山草甸实景底图，写给远方的信',
    orientation: 'landscape',
    layout: 'scene',
    motif: 'none',
    bgImage: bgHighland,
    palette: {
      bg: '#eef2e6',
      bgPlain: '#e7ecdf',
      ink: '#2c3527',
      inkSoft: '#55624c',
      accent: '#4c7a4c',
      line: '#c8d4bc',
      footer: '#52634a',
    },
  },
  {
    id: 'poppy',
    name: '花田信笺',
    description: '橙色花海实景底图，明亮热烈的问候',
    orientation: 'landscape',
    layout: 'scene',
    motif: 'none',
    bgImage: bgPoppy,
    palette: {
      bg: '#fdf3e4',
      bgPlain: '#f7ead5',
      ink: '#4a3520',
      inkSoft: '#7d6444',
      accent: '#c47b2a',
      line: '#e8d3b0',
      footer: '#8a6a3c',
    },
  },
  {
    id: 'castle',
    name: '童话城堡',
    description: '新天鹅堡实景底图，童话感十足',
    orientation: 'landscape',
    layout: 'scene',
    motif: 'none',
    bgImage: bgCastle,
    palette: {
      bg: '#eef2f6',
      bgPlain: '#e6ecf2',
      ink: '#2b3440',
      inkSoft: '#55636f',
      accent: '#4a6f96',
      line: '#c6d2dd',
      footer: '#4f6376',
    },
  },
  {
    id: 'lakeside',
    name: '峡湾湖光',
    description: '蓝色峡湾实景底图，辽阔与平静',
    orientation: 'landscape',
    layout: 'scene',
    motif: 'none',
    bgImage: bgSea,
    bgOverlay: 'rgba(244, 250, 250, 0.78)',
    palette: {
      bg: '#e9f2f0',
      bgPlain: '#e0edea',
      ink: '#253a36',
      inkSoft: '#4c6a63',
      accent: '#2f8071',
      line: '#bddbd3',
      footer: '#3d6a5f',
    },
  },
  {
    id: 'woodland',
    name: '溪林漫步',
    description: '森林瀑布实景底图，清爽的自然气息',
    orientation: 'landscape',
    layout: 'scene',
    motif: 'none',
    bgImage: bgForest,
    bgOverlay: 'rgba(240, 250, 242, 0.8)',
    palette: {
      bg: '#eaf4ec',
      bgPlain: '#e1efe4',
      ink: '#243b2c',
      inkSoft: '#4c6452',
      accent: '#3e7d4e',
      line: '#bedcc6',
      footer: '#42604a',
    },
  },
  {
    id: 'paper',
    name: '素纸纹理',
    description: '皱纸纹理铺满整卡，朴素的手写感',
    orientation: 'landscape',
    layout: 'banner',
    motif: 'none',
    bgImage: bgPaper,
    bgOverlay: 'rgba(255, 253, 248, 0.66)',
    palette: {
      bg: '#f7f5f1',
      bgPlain: '#f2efe9',
      ink: '#33302b',
      inkSoft: '#6b665e',
      accent: '#8c8276',
      line: '#d8d2c8',
      footer: '#7d766c',
    },
  },

  /* ---------------- 竖图模板 ---------------- */
  {
    id: 'scroll',
    name: '竖幅画卷',
    description: '左侧竖幅大图撑满高度，适合竖拍的照片',
    orientation: 'portrait',
    layout: 'tall-left',
    motif: 'corner',
    palette: {
      bg: 'linear-gradient(165deg, #f6f1e6 0%, #eae0cc 100%)',
      bgPlain: '#f0e8d9',
      ink: '#3a3225',
      inkSoft: '#6e6250',
      accent: '#a2653c',
      line: '#d4c6ab',
      footer: '#82724f',
    },
  },
  {
    id: 'pine',
    name: '松风竖版',
    description: '黛青配色配竖幅照片，山水画卷的气息',
    orientation: 'portrait',
    layout: 'tall-left',
    motif: 'dots',
    palette: {
      bg: 'linear-gradient(160deg, #edf2ee 0%, #dfe9e0 100%)',
      bgPlain: '#e6ede7',
      ink: '#28332c',
      inkSoft: '#4f6156',
      accent: '#4a7a5c',
      line: '#c3d4c8',
      footer: '#47604f',
    },
  },
  {
    id: 'polaroid',
    name: '拍立得',
    description: '两张竖幅拍立得并排，白边相纸质感',
    orientation: 'portrait',
    layout: 'tall-duo',
    motif: 'tape',
    palette: {
      bg: '#fdfcf8',
      bgPlain: '#fdfcf8',
      ink: '#33302a',
      inkSoft: '#6f6a5e',
      accent: '#c96f4a',
      line: '#e6e0d2',
      footer: '#9c9484',
    },
  },
  {
    id: 'window',
    name: '舷窗远望',
    description: '横版卡片配右侧竖幅照片，像舷窗外的风景',
    orientation: 'landscape',
    layout: 'split',
    motif: 'stamp',
    palette: {
      bg: 'linear-gradient(155deg, #f4f0e7 0%, #e9e1d2 100%)',
      bgPlain: '#eee7d9',
      ink: '#38321f',
      inkSoft: '#6c6449',
      accent: '#b07d3e',
      line: '#d8cdb4',
      footer: '#8a7c58',
    },
  },
]

const TEMPLATE_MAP = new Map(POSTCARD_TEMPLATES.map((t) => [t.id, t]))

/** 按 id 取模板，非法 id 回退到默认模板 */
export function getPostcardTemplate(id: string | null | undefined): PostcardTemplate {
  if (!id) return TEMPLATE_MAP.get(DEFAULT_POSTCARD_TEMPLATE)!
  return TEMPLATE_MAP.get(id) ?? TEMPLATE_MAP.get(DEFAULT_POSTCARD_TEMPLATE)!
}
