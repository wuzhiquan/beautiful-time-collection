import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      // 独立版：@timebook/shared 类型库内联为本目录文件
      '@timebook/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5174,
    // 本地开发代理：PHP 后端（php -S 或本地 PHP 环境）
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
