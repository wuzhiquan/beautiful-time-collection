<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Loader2, Stamp } from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { ApiError } from '../api/client'
import PostcardTemplate from '../components/PostcardTemplate.vue'
import {
  POSTCARD_TEMPLATES,
  DEFAULT_POSTCARD_TEMPLATE,
  DEFAULT_POSTCARD_TIPS,
} from '../postcard/templates'

const auth = useAuthStore()
const ui = useUiStore()

/* ============================ 模板选择与 tips 设置 ============================ */
const pcTemplate = ref(auth.user?.postcardTemplate ?? DEFAULT_POSTCARD_TEMPLATE)
const pcTips = ref(auth.user?.postcardTips ?? DEFAULT_POSTCARD_TIPS)
const savingPostcard = ref(false)
const postcardSaved = ref(false)
const postcardError = ref('')

const pcPreviewDate = '2026年11月3日'
const pcPreviewContent = '今天的风很温柔，和你一起散步的傍晚，连影子都被拉得很长很长。'

const portraitTemplates = computed(() =>
  POSTCARD_TEMPLATES.filter((t) => t.orientation === 'portrait'),
)
const landscapeTemplates = computed(() =>
  POSTCARD_TEMPLATES.filter((t) => t.orientation === 'landscape'),
)

const tipsLength = computed(() => pcTips.value.trim().length)

function selectPostcardTemplate(id: string) {
  pcTemplate.value = id
  postcardSaved.value = false
}

async function savePostcard() {
  if (savingPostcard.value) return
  postcardError.value = ''
  postcardSaved.value = false
  const tips = pcTips.value.trim()
  if (tips.length > 60) {
    postcardError.value = 'tips 文案过长（最多 60 字）'
    return
  }
  savingPostcard.value = true
  try {
    await auth.updateProfile({ postcardTemplate: pcTemplate.value, postcardTips: tips })
    postcardSaved.value = true
    ui.notify('明信片模板已保存', 'success')
  } catch (error) {
    postcardError.value = error instanceof ApiError ? error.message : '保存失败，请稍后再试'
  } finally {
    savingPostcard.value = false
  }
}

onMounted(() => {
  // 若用户资料已就绪，用账号已保存的模板与 tips 初始化本地状态
  if (auth.user) {
    pcTemplate.value = auth.user.postcardTemplate ?? DEFAULT_POSTCARD_TEMPLATE
    pcTips.value = auth.user.postcardTips ?? DEFAULT_POSTCARD_TIPS
  }
})
</script>

<template>
  <div class="pc-page">
    <header class="pc-page-head">
      <h1><Stamp :size="22" /> 明信片</h1>
      <p class="tiny muted">挑选一套喜欢的模板与底部文案，导出明信片的「拼图」选项会套用这里的设置</p>
    </header>

    <!-- tips 设置 -->
    <section class="tips-card card">
      <p v-if="postcardError" class="form-banner" role="alert">{{ postcardError }}</p>
      <p v-if="postcardSaved" class="form-banner ok" role="status">
        <Check :size="15" />模板与文案已更新，下次导出明信片即可生效
      </p>

      <div class="tips-row">
        <div class="tips-field">
          <label class="field-label" for="pc-tips">底部 tips 文案</label>
          <input
            id="pc-tips"
            v-model="pcTips"
            class="input"
            type="text"
            maxlength="60"
            placeholder="美好时光集 · 留住此刻"
            @input="postcardSaved = false"
          />
          <p class="field-hint">显示在明信片右下角，最多 60 字（{{ tipsLength }}/60），留空则不显示</p>
        </div>
        <button class="btn btn-primary tips-save" type="button" :disabled="savingPostcard" @click="savePostcard">
          <Loader2 v-if="savingPostcard" class="spin" :size="15" />
          <Check v-else :size="15" />
          {{ savingPostcard ? '保存中' : '保存设置' }}
        </button>
      </div>
    </section>

    <!-- 横版模板 -->
    <section class="tpl-section">
      <h2 class="tpl-title">横版模板 <span class="tiny muted">（{{ landscapeTemplates.length }} 款）</span></h2>
      <div class="pc-grid">
        <button
          v-for="t in landscapeTemplates"
          :key="t.id"
          type="button"
          class="pc-card"
          :class="{ 'is-active': pcTemplate === t.id }"
          :aria-pressed="pcTemplate === t.id"
          @click="selectPostcardTemplate(t.id)"
        >
          <span class="pc-thumb">
            <PostcardTemplate
              :template="t"
              :date-label="pcPreviewDate"
              mood="JOYFUL"
              :content="pcPreviewContent"
              :tips="pcTips"
              preview
            />
          </span>
          <span class="pc-name">{{ t.name }}</span>
          <span class="pc-desc">{{ t.description }}</span>
          <span v-if="pcTemplate === t.id" class="pc-check"><Check :size="14" /></span>
        </button>
      </div>
    </section>

    <!-- 竖版模板 -->
    <section class="tpl-section">
      <h2 class="tpl-title">竖版模板 <span class="tiny muted">（{{ portraitTemplates.length }} 款）</span></h2>
      <div class="pc-grid">
        <button
          v-for="t in portraitTemplates"
          :key="t.id"
          type="button"
          class="pc-card"
          :class="{ 'is-active': pcTemplate === t.id }"
          :aria-pressed="pcTemplate === t.id"
          @click="selectPostcardTemplate(t.id)"
        >
          <span class="pc-thumb">
            <PostcardTemplate
              :template="t"
              :date-label="pcPreviewDate"
              mood="JOYFUL"
              :content="pcPreviewContent"
              :tips="pcTips"
              preview
            />
          </span>
          <span class="pc-name">{{ t.name }}</span>
          <span class="pc-desc">{{ t.description }}</span>
          <span v-if="pcTemplate === t.id" class="pc-check"><Check :size="14" /></span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.pc-page {
  max-width: 980px;
  margin: 0 auto;
}

.pc-page-head {
  margin-bottom: 18px;
}

.pc-page-head h1 {
  font-size: 26px;
  display: inline-flex;
  align-items: center;
  gap: 9px;
}

/* ---------- tips 设置 ---------- */
.tips-card {
  padding: 18px 20px;
  margin-bottom: 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tips-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.tips-field {
  flex: 1 1 300px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tips-save {
  flex: none;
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

/* ---------- 模板分区 ---------- */
.tpl-section {
  margin-bottom: 26px;
}

.tpl-title {
  font-size: 17px;
  margin-bottom: 12px;
  font-family: var(--font-display);
}

.pc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 14px;
}

.pc-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  padding: 10px;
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

.pc-card:hover {
  border-color: var(--clay);
  transform: translateY(-2px);
}

.pc-card.is-active {
  border-color: var(--clay);
  box-shadow: var(--clay-ring);
}

.pc-thumb {
  display: block;
  width: 100%;
  overflow: hidden;
  border-radius: 8px;
  background: var(--surface-sunken);
  line-height: 0;
}

/* PostcardTemplate 预览以 em 为单位，外层缩小字号即可整体缩放 */
.pc-thumb :deep(.pcard) {
  width: 100%;
  font-size: 6.5px;
  margin: 0 auto;
}

.pc-name {
  font-size: 13.5px;
  color: var(--ink);
  font-weight: 500;
}

.pc-desc {
  font-size: 11.5px;
  color: var(--ink-mute);
  line-height: 1.45;
}

.pc-check {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--clay);
  color: #fff8f2;
}

.spin {
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 移动端 ---------- */
@media (max-width: 640px) {
  .pc-page-head {
    margin-bottom: 14px;
  }

  .pc-page-head h1 {
    font-size: 22px;
  }

  .tips-card {
    padding: 14px 14px;
    margin-bottom: 18px;
  }

  .tips-row {
    gap: 10px;
  }

  .tips-field {
    flex: 1 1 100%;
  }

  .tips-save {
    flex: 1 1 100%;
    justify-content: center;
    padding-top: 11px;
    padding-bottom: 11px;
  }

  .tpl-section {
    margin-bottom: 20px;
  }

  .tpl-title {
    font-size: 16px;
    margin-bottom: 10px;
  }

  /* 小屏固定两列，避免 1 列排布导致页面过长 */
  .pc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .pc-card {
    padding: 8px;
    gap: 4px;
  }

  .pc-name {
    font-size: 13px;
  }

  .pc-desc {
    font-size: 11px;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  .pc-thumb :deep(.pcard) {
    font-size: 6px;
  }
}
</style>
