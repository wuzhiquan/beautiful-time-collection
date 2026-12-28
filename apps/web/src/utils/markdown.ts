import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({
  gfm: true,
  breaks: true,
})

/**
 * 把用户 Markdown 源码转为「已消毒」的 HTML 字符串。
 * 必须经过 DOMPurify 过滤，否则记录里的原始 HTML/<script> 会带来 XSS 风险。
 */
export function renderMarkdown(source: string): string {
  if (!source || !source.trim()) return ''
  const rawHtml = marked.parse(source, { async: false }) as string
  return DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    // style：保留编辑器「文字颜色 / 高亮」的行内样式；target/rel 用于链接
    ADD_ATTR: ['target', 'rel', 'style'],
  })
}

/** 粗略估算纯文本长度（用于字数提示），去掉 Markdown 标记与空白。 */
export function markdownPlainLength(source: string): number {
  if (!source) return 0
  const stripped = source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_~`>\\-]+/g, ' ')
    .replace(/\s+/g, '')
  return stripped.length
}
