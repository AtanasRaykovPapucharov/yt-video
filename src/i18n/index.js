// Езици: български (по подразбиране) и английски. Само тези два.
// t() може да се вика и извън компонентите (известия, статус, canvas надписи).
import { createI18n } from 'vue-i18n'
import { Lang } from 'quasar'
import quasarBg from 'quasar/lang/bg.js'
import quasarEn from 'quasar/lang/en-US.js'
import bg from './bg.js'
import en from './en.js'
import { P } from '@/host/settings.js'

export const LOCALES = [
  { value: 'bg', label: 'БГ', name: 'Български' },
  { value: 'en', label: 'EN', name: 'English' }
]

const initial = P.lang === 'en' ? 'en' : 'bg'

export const i18n = createI18n({
  legacy: false,
  locale: initial,
  fallbackLocale: 'bg',
  messages: { bg, en },
  missingWarn: false,
  fallbackWarn: false
})

export const t = (...args) => i18n.global.t(...args)

export function setLocale (lang) {
  lang = lang === 'en' ? 'en' : 'bg'
  i18n.global.locale.value = lang
  P.lang = lang
  Lang.set(lang === 'en' ? quasarEn : quasarBg)
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}

export const locale = () => i18n.global.locale.value
