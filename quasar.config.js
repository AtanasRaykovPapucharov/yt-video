// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app'
import fs from 'node:fs'

// .env.local / .env (локално). На Vercel променливите идват от проекта.
for (const f of ['.env.local', '.env']) if (fs.existsSync(f)) process.loadEnvFile(f)

/**
 * Supabase: приемаме имената, които слага интеграцията Vercel ↔ Supabase, и нашите UG_*.
 * В браузъра отиват САМО адресът и публичният (publishable/anon) ключ.
 */
const pick = (...names) => names.map(n => process.env[n]).find(Boolean) || ''
const SUPABASE_URL = pick('UG_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'VITE_SUPABASE_URL')
const SUPABASE_KEY = pick(
  'UG_SUPABASE_KEY',
  'SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY'
)
// предпазител: таен ключ никога не трябва да стигне до браузъра
function isSecret (key) {
  if (key.startsWith('sb_secret_')) return true
  const part = key.split('.')[1]
  if (!part) return false
  try { return JSON.parse(Buffer.from(part, 'base64url').toString()).role === 'service_role' } catch { return false }
}
if (SUPABASE_KEY && isSecret(SUPABASE_KEY)) {
  throw new Error('Supabase: ключът е ТАЕН (service_role / sb_secret_). Сложи публичния (publishable / anon) ключ.')
}

export default defineConfig((/* ctx */) => {
  return {
    // app boot file (/src/boot) — шрифтовете за canvas-а и интерфейса
    boot: ['i18n', 'fonts', 'cloud'],

    css: ['app.scss'],

    // връзката с Game Book Hub (адрес, бутон) — само в истинския сайт:
    // не и в самостоятелната версия (UG_INLINE), нито в e2e тестовете (UG_HUB=0 — без външни скриптове)
    htmlVariables: { hub: !process.env.UG_INLINE && process.env.UG_HUB !== '0' },

    // https://github.com/quasarframework/quasar/tree/dev/extras
    extras: ['material-icons'],

    build: {
      // <gbh-hub-link> е custom element от gamebookhub.com/embed/hub-link.js
      viteVuePluginOptions: {
        template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('gbh-') } }
      },
      target: {
        // browser: 'baseline-widely-available',
        // node: 'node22'
      },
      vueRouterMode: 'hash', // 'hash' работи и на GitHub Pages без допълнителни настройки
      publicPath: './',      // относителни пътища — работи в коя да е папка на сайта

      // стойности за браузъра (import.meta.env.UG_*)
      defineEnv: {
        UG_SUPABASE_URL: SUPABASE_URL,
        UG_SUPABASE_KEY: SUPABASE_KEY
      },

      // UG_INLINE=1 npm run build → шрифтовете и иконите се вграждат в CSS (за хостинг без собствени шрифтови файлове)
      extendViteConf (viteConf) {
        if (process.env.UG_INLINE) {
          viteConf.build = viteConf.build || {}
          viteConf.build.assetsInlineLimit = 100_000_000
        }
      }
    },

    devServer: {
      open: true
    },

    framework: {
      config: {
        dark: true
      },
      lang: 'bg',
      plugins: ['Notify', 'Dialog']
    },

    animations: []
  }
})
