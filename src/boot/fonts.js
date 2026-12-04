// Самостоятелно хостнати шрифтове с кирилица (без Google Fonts).
// Зареждаме ги изрично, за да ги има canvas-ът, когато рисува надписите.
import { defineBoot } from '#q-app'
// само кирилица и латиница — без излишни езикови подмножества
import '@fontsource/rubik/cyrillic-400.css'
import '@fontsource/rubik/latin-400.css'
import '@fontsource/rubik/cyrillic-500.css'
import '@fontsource/rubik/latin-500.css'
import '@fontsource/rubik/cyrillic-700.css'
import '@fontsource/rubik/latin-700.css'
import '@fontsource/unbounded/cyrillic-800.css'
import '@fontsource/unbounded/latin-800.css'
import '@fontsource/unbounded/cyrillic-900.css'
import '@fontsource/unbounded/latin-900.css'

export default defineBoot(() => {
  if (typeof document !== 'undefined' && document.fonts) {
    for (const f of ['900 40px Unbounded', '800 40px Unbounded', '500 26px Rubik']) {
      document.fonts.load(f, 'Ъндърграунд').catch(() => {})
    }
  }
})
