// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from '#q-app'

export default defineConfig((/* ctx */) => {
  return {
    // app boot file (/src/boot) — шрифтовете за canvas-а и интерфейса
    boot: ['fonts'],

    css: ['app.scss'],

    // https://github.com/quasarframework/quasar/tree/dev/extras
    extras: ['material-icons'],

    build: {
      target: {
        // browser: 'baseline-widely-available',
        // node: 'node22'
      },
      vueRouterMode: 'hash', // 'hash' работи и на GitHub Pages без допълнителни настройки
      publicPath: './',      // относителни пътища — работи в коя да е папка на сайта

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
      plugins: ['Notify']
    },

    animations: []
  }
})
