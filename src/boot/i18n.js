// Езикът на интерфейса. Видеото (надписите на сцената) винаги е на кирилица с lang="bg".
import { defineBoot } from '#q-app'
import { i18n, setLocale, locale } from '@/i18n/index.js'

export default defineBoot(({ app }) => {
  app.use(i18n)
  setLocale(locale())
})
