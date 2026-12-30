/**
 * 开发专用：明信片模板静态预览页（不经登录/路由）。
 * 仅用于 `postcard-preview.html`，不参与生产构建（build 入口只有 index.html）。
 */
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PreviewApp from './PreviewApp.vue'
import '../styles/global.css'

createApp(PreviewApp).use(createPinia()).mount('#app')
