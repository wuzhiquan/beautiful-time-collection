import DOMPurify from 'dompurify'

/**
 * 明信片专用 Markdown 渲染。
 *
 * 明信片空间有限，仅支持「简单」排版：加粗、斜体、行内代码与换行。
 * 其余 Markdown 特性（标题、列表、表格、代码块、引用、图片、分割线等）视为
 * 「复杂格式」，不在明信片上呈现，由 hasComplexMarkdown 提前检测并提示用户。
 *
 * 这里不依赖 marked，而是自行解析允许的特性，从根上保证输出可控、无 XSS。
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 在一小段已转义的纯文本上应用行内格式（加粗 / 斜体 / 行内代码） */
function applyInline(escaped: string): string {
  // 行内代码优先处理，避免其内部被其它规则误伤
  let html = escaped.replace(/`([^`]+)`/g, (_m, code: string) => `<code>${code}</code>`)
  // 加粗 **text** 或 __text__
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/__([^_]+)__/g, '<strong>$1</strong>')
  // 斜体 *text* 或 _text_
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  html = html.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>')
  // 删除线 ~~text~~：明信片不支持删除线，仅去掉标记保留文字
  html = html.replace(/~~([^~]+)~~/g, '$1')
  return html
}

/**
 * 把简单 Markdown 渲染为安全 HTML；复杂特性会被忽略。
 *
 * 明信片支持「简单」行内样式：加粗、斜体、行内代码，以及编辑器产生的
 * 文字颜色（<span style="color">）、高亮（background-color）、下划线（<u>）。
 * 其余 Markdown 特性（标题、列表、表格、代码块、引用、图片、分割线等）视为
 * 「复杂格式」，不在明信片上呈现，由 hasComplexMarkdown 提前检测并提示用户。
 *
 * 关键：输出为「行内流式」内容（段内软换行与段落之间都用单个 <br> 连接），
 * 不要包裹成块级 <p>，也不要用 <br><br> 做段间距。
 *
 * 原因：明信片正文用 -webkit-line-clamp 按「真实文字行」截断。
 * 1) line-clamp 作用于块级子元素时会按「子元素个数」而非「文字行数」计数，
 *    导致省略号落在中间段落、末行被容器 overflow 裁掉；保持行内流可避免。
 * 2) 更隐蔽的坑：<br><br> 会在两段落之间产生一个「空行盒」，它同样占用 line-clamp
 *    的行数预算，并且当这个空行恰好成为被截断的「最后一行」时，省略号会孤零零地
 *    落在空白行上（而非真正的末行文字）。统一用单个 <br> 连接即可杜绝此现象，
 *    保证省略号永远落在最末可见的真实文字行。
 */

// 允许保留的「简单」行内标签；其余 HTML（div/p/标题/列表/表格/图片/脚本…）一律剥离
const ALLOWED_INLINE_TAGS = ['span', 'u', 'code', 'strong', 'em', 'br'] as const
// 仅放行的内联样式属性，杜绝任意 CSS 注入
const ALLOWED_STYLE_PROPS = ['color', 'background-color']

// 仅捕获被白名单放行的标签为「标签 token」，文本片段单独处理
const TOKEN_RE = /(<\/?(?:span|u|code|strong|em)\b[^>]*>)/gi

/**
 * 用 DOMPurify 仅放行白名单内的简单行内标签，剥离其余所有 HTML，
 * 并把 <span> 的 style 限制为 color / background-color，从根上防 XSS 与任意样式。
 */
function sanitizeInline(input: string): string {
  const onAttr = (_node: Node, data: { attrName: string; attrValue: string }) => {
    if (data.attrName === 'style') {
      const kept: string[] = []
      data.attrValue.split(';').forEach((decl) => {
        const i = decl.indexOf(':')
        if (i === -1) return
        const prop = decl.slice(0, i).trim().toLowerCase()
        const val = decl.slice(i + 1).trim()
        if (ALLOWED_STYLE_PROPS.includes(prop) && !/(expression|url\s*\(|javascript:|@import)/i.test(val)) {
          kept.push(`${prop}: ${val}`)
        }
      })
      data.attrValue = kept.join('; ')
    }
  }
  DOMPurify.addHook('uponSanitizeAttribute', onAttr)
  try {
    return DOMPurify.sanitize(input, {
      ALLOWED_TAGS: [...ALLOWED_INLINE_TAGS],
      ALLOWED_ATTR: ['style'],
      FORBID_TAGS: ['style', 'script'],
    })
  } finally {
    DOMPurify.removeHook('uponSanitizeAttribute')
  }
}

export function renderSimpleMarkdown(source: string): string {
  if (!source || !source.trim()) return ''
  // 1) 先把可能混进来的 <br> 统一成换行
  let working = source.replace(/<br\s*\/?>/gi, '\n')
  // 2) 消毒：仅保留简单行内标签，剥离复杂 HTML，限制 span 样式为颜色/高亮
  working = sanitizeInline(working)

  // 3) 按标签切分为 token：偶数位为「文本片段」，奇数位为「安全标签」（原样保留）。
  //    文本片段转义后应用 Markdown 行内格式；标签已是消毒后的安全 HTML，不再转义。
  const tokens = working.split(TOKEN_RE)
  let html = ''
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i]
    if (i % 2 === 1) {
      html += tk // 标签 token：span/u/code/strong/em，安全
      continue
    }
    // 文本片段：按段落（空行）切分，段内软换行转 <br>，再应用行内 markdown
    const blockHtml = tk
      .split(/\n{2,}/)
      .filter((b) => b.trim())
      .map((block) => {
        const lines = block.split(/\n/).map((line) => applyInline(escapeHtml(line)))
        return lines.join('<br>')
      })
    html += blockHtml.join('<br>')
  }
  html = html.replace(/(?:<br>)+$/i, '')

  // 4) 末轮消毒（理论上已安全，双保险；同时放行 color/bg 的 span 与下划线）
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...ALLOWED_INLINE_TAGS],
    ALLOWED_ATTR: ['style'],
  })
}

/**
 * 检测是否包含「复杂」Markdown 特性。
 * 命中任一即视为复杂：标题、有序/无序列表、任务列表、表格、围栏代码块、
 * 行内代码块以外的代码块、引用、图片、分割线。
 */
export function hasComplexMarkdown(source: string): boolean {
  if (!source) return false
  const lines = source.split(/\r?\n/)

  // 围栏代码块 ```
  if (/^\s*```/.test(source)) return true
  // 标题 # ~ ######
  if (/^\s{0,3}#{1,6}\s+\S/.test(source)) return true
  // 水平分割线 --- / *** / ___
  if (lines.some((l) => /^\s*([-*_])(\s*\1){2,}\s*$/.test(l))) return true
  // 图片 ![alt](url)
  if (/!\[[^\]]*\]\([^)]*\)/.test(source)) return true
  // 表格：含 | 的行且至少两处，或分隔行 |---|---|
  if (lines.some((l) => /^[\s|:-]*(?:\|[\s:,-]*){2,}$/.test(l) || (l.includes('|') && (l.match(/\|/g)?.length ?? 0) >= 2))) return true

  for (const raw of lines) {
    const line = raw.trimStart()
    // 引用 >
    if (/^>\s?/.test(line)) return true
    // 无序列表 - * +
    if (/^[-*+]\s+/.test(line)) return true
    // 有序列表 1. 2)
    if (/^\d+[.)]\s+/.test(line)) return true
    // 任务列表 - [ ] / - [x]
    if (/^[-*+]\s+\[[ xX]\]\s+/.test(line)) return true
  }
  return false
}
