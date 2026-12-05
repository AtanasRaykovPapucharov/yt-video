// Монтаж като в Shotcut: няколко файла в пътечка, разделяне, местене с магнит, рязане, сливане, приближаване.
import { test, expect } from '@playwright/test'
import { startEpisode, file, watchErrors } from './helpers.js'

const clipsOf = page => page.locator('[data-ch="narr"] .clip')
/** Начало, вход, изход на клиповете в пътечката — от записания епизод. */
const spans = page => page.evaluate(() => new Promise(res => {
  const q = indexedDB.open('ug-puppeteer', 1)
  q.onsuccess = () => {
    const g = q.result.transaction('episodes').objectStore('episodes').get(localStorage.getItem('ug-last-episode'))
    g.onsuccess = () => res(g.result.settings.tracks.narr.map(c => [c.start, c.in, c.out]).sort((a, b) => a[0] - b[0] || a[1] - b[1]))
  }
}))

test('няколко файла, разделяне, местене, рязане, сливане, отмяна, запазване', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page, 'Разказ', 'Монтаж')
  await page.locator('[data-ch="narr"]').locator('xpath=preceding-sibling::div[1]').locator('input[type=file]').setInputFiles([file('a.wav', 6, 220), file('b.wav', 4, 260)])
  await expect(clipsOf(page).locator('.clipname')).toHaveText(['a.wav', 'b.wav'])
  await expect(page.locator('.time')).toContainText('/ 0:10')

  // разделяне на 2 сек: избран клип + S
  const ruler = await page.locator('.ruler').boundingBox()
  const len = 30, x = s => ruler.x + ruler.width * s / len
  await page.mouse.click(x(2), ruler.y + 5)
  await clipsOf(page).first().click()
  await page.keyboard.press('KeyS')
  await expect(clipsOf(page)).toHaveCount(3)

  // местене на втората половина с 3 сек надясно → залепва се за началото на b (6 сек)
  const mid = await clipsOf(page).nth(1).boundingBox()
  await page.mouse.move(mid.x + 20, mid.y + mid.height / 2)
  await page.mouse.down()
  await page.mouse.move(mid.x + 20 + (x(3.9) - x(0)), mid.y + mid.height / 2, { steps: 8 })
  await expect(page.locator('.guide')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  expect(await spans(page)).toEqual([[0, 0, 2], [6, 0, 4], [6, 2, 6]])

  // отмяна връща мястото; сливане на двете половини на a
  await page.keyboard.press('Control+z')
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  expect(await spans(page)).toEqual([[0, 0, 2], [2, 2, 6], [6, 0, 4]])
  await clipsOf(page).first().click({ button: 'right' })
  await page.locator('.q-menu .q-item').filter({ hasText: 'Слей със следващия' }).click()
  await expect(clipsOf(page)).toHaveCount(2)
  await expect(page.locator('.q-menu')).toHaveCount(0)

  // рязане на края на a с 1 сек
  const a = await clipsOf(page).first().boundingBox()
  await page.mouse.move(a.x + a.width - 3, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width - 3 - (x(1) - x(0)), a.y + a.height / 2, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  expect(await spans(page)).toEqual([[0, 0, 5], [6, 0, 4]])
  // „изтрий и придърпай“ a → b се мести с дължината на a (5 сек)
  await clipsOf(page).first().click()
  await page.keyboard.press('Shift+Delete')
  await expect(clipsOf(page)).toHaveCount(1)
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  expect(await spans(page)).toEqual([[1, 0, 4]])  // b беше на 6, a (5 сек след рязането) изчезна → 6 − 5 = 1

  // запазено с презареждане
  await page.reload()
  await expect(clipsOf(page).locator('.clipname')).toHaveText(['b.wav'])
  errs.check()
})

test('клип в друга пътечка с влачене; приближаване и превъртане', async ({ page }) => {
  await startEpisode(page, 'Интервю', 'Две пътечки')
  await page.locator('[data-ch="narr"]').locator('xpath=preceding-sibling::div[1]').locator('input[type=file]').setInputFiles([file('host.wav', 4), file('gost.wav', 3, 330)])
  await expect(clipsOf(page)).toHaveCount(2)
  const g = await clipsOf(page).nth(1).boundingBox()
  const target = await page.locator('[data-ch="intv"]').boundingBox()
  await page.mouse.move(g.x + 10, g.y + g.height / 2)
  await page.mouse.down()
  await page.mouse.move(g.x + 10, target.y + target.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('[data-ch="intv"] .clipname')).toHaveText(['gost.wav'])
  await expect(clipsOf(page)).toHaveCount(1)

  // приближаване: + три пъти, линийката показва десети от секундата; 0 — целият епизод
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Приближи' }).click()
  await expect(page.locator('.tick').first()).toHaveText(/\d:\d\d\.\d/)
  await expect(page.locator('.hbar i')).toBeVisible()
  await page.locator('.lanes').hover()
  await page.mouse.wheel(0, 0)
  await page.keyboard.press('Digit0')
  await expect(page.locator('.hbar i')).toHaveCount(0)
})
