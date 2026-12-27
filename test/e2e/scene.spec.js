// Водещият в ъгъла, отметките на надписите, истински снимки на плакатите.
import { test, expect } from '@playwright/test'
import { startEpisode, photo, file, watchErrors, resetCloud, cloudState } from './helpers.js'

const openSection = async (page, name) => {
  if (!(await page.locator('.q-drawer--left').isVisible())) await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await page.getByRole('button', { name: `Разширете "${name}"` }).click()
}
/** Средният цвят на част от кадъра (x, y, w, h — дял от ширината/височината). */
const avg = (page, x, y, w, h) => page.locator('canvas.cv').evaluate((c, r) => {
  const d = c.getContext('2d').getImageData(r[0] * c.width, r[1] * c.height, r[2] * c.width, r[3] * c.height).data
  let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]
  return s / (d.length / 4) / 3
}, [x, y, w, h])

test('снимки на плакатите: слот, няколко наведнъж, ксерокс, пазят се', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page, 'Разказ', 'Плакати')
  await openSection(page, 'Сцена')
  const slot1 = page.getByRole('button', { name: 'Сложи снимка на плакат 1' })
  const ch1 = page.waitForEvent('filechooser')
  await slot1.click()
  await (await ch1).setFiles(photo('grupa.png', 600, 400, 1))
  await expect(page.getByRole('button', { name: 'Смени снимката на плакат 1' }).locator('img')).toBeVisible()

  const ch2 = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Няколко наведнъж…' }).click()
  await (await ch2).setFiles([photo('b.png', 300, 400, 2), photo('c.png', 400, 300, 3)])
  await expect(page.locator('.photos .slots img')).toHaveCount(3)

  await page.getByRole('switch', { name: 'Като ксерокс (черно-бяло)' }).click().catch(() => page.getByText('Като ксерокс').click())
  await expect(page.locator('.photos .slots img.xerox')).toHaveCount(3)

  // голяма снимка зад водещия
  const ch3 = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Сложи снимка на цял екран' }).click()
  await (await ch3).setFiles(photo('live.png', 800, 450, 4))
  await expect(page.locator('.photos .slot.wide img')).toBeVisible()

  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  await page.reload()
  await openSection(page, 'Сцена')
  await expect(page.locator('.photos .slots img')).toHaveCount(3)
  await expect(page.locator('.photos .slot.wide img')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Епизоди' }).click()
  await expect(page.locator('.q-dialog .q-item').filter({ hasText: 'Плакати' })).toContainText('4 снимки')
  errs.check()
})

test('водещият в ъгъла: P, ъгъл, размер, снимка отзад, маркер в дубъл', async ({ page }) => {
  await startEpisode(page, 'Разказ', 'Ъгъл')
  await page.locator('.lanes input[type=file]').nth(1).setInputFiles(file('glas.wav', 4))
  await expect(page.locator('.clipname')).toHaveCount(1)
  const pip = page.getByRole('button', { name: /Водещият в ъгъла/ })
  // рамката долу вдясно: там кадърът се сменя (рамка с цвета на водещия)
  const before = await avg(page, 0.7, 0.55, 0.28, 0.4)
  await page.locator('canvas.cv').click()
  await page.keyboard.press('KeyP')
  await expect(pip).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(900)
  const after = await avg(page, 0.7, 0.55, 0.28, 0.4)
  expect(Math.abs(after - before)).toBeGreaterThan(3)
  await page.getByRole('radio', { name: 'Горе вляво' }).click()
  await expect(page.getByRole('radio', { name: 'Горе вляво' })).toHaveAttribute('aria-checked', 'true')

  // в дубъл P става маркер в пътечката „Кукловод“ (фокусът — на сцената, не на бутона за ъгъла)
  await page.locator('canvas.cv').click()
  await page.keyboard.press('KeyP') // обратно на цял кадър
  await page.keyboard.press('KeyR')
  await page.keyboard.press('Space')
  await page.waitForTimeout(600)
  await page.keyboard.press('KeyP')
  await page.waitForTimeout(400)
  await page.keyboard.press('Space')
  await page.keyboard.press('KeyR')
  await expect(page.locator('.mk')).toHaveCount(1)
  await expect(page.locator('.mk')).toHaveAttribute('aria-label', /Водещ: в ъгъла/)
})

test('отметките скриват надписите от кадъра, текстът остава', async ({ page }) => {
  await startEpisode(page, 'Разказ', 'Надписи')
  await page.waitForTimeout(800)
  const logoOn = await avg(page, 0.01, 0.02, 0.3, 0.08) // светлият етикет с името на канала
  await openSection(page, 'Надписи')
  const cb = page.getByRole('checkbox', { name: 'Показвай „Име на канала“' })
  await expect(cb).toHaveAttribute('aria-checked', 'true')
  await cb.click()
  await expect(cb).toHaveAttribute('aria-checked', 'false')
  await page.waitForTimeout(300)
  expect(await avg(page, 0.01, 0.02, 0.3, 0.08)).toBeLessThan(logoOn - 20)
  await expect(page.getByLabel('Име на канала', { exact: true })).toHaveValue('ЪНДЪРГРАУНД БГ')
  await page.reload()
  await openSection(page, 'Надписи')
  await expect(page.getByRole('checkbox', { name: 'Показвай „Име на канала“' })).toHaveAttribute('aria-checked', 'false')
})

test('снимките отиват и в облака', async ({ page }) => {
  await resetCloud()
  await startEpisode(page, 'Разказ', 'Облак със снимка')
  await openSection(page, 'Сцена')
  const ch = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Сложи снимка на плакат 2' }).click()
  await (await ch).setFiles(photo('grupa.png', 500, 300, 5))
  await expect(page.locator('.photos .slots img')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Профил и облак' }).click()
  await page.getByLabel('Имейл').fill('mc@example.com')
  await page.getByRole('button', { name: 'Прати ми линк за вход' }).click()
  await page.getByLabel('Код от писмото').fill('123456')
  await page.getByRole('button', { name: 'Влез', exact: true }).click()
  await expect.poll(async () => (await cloudState()).uploads.map(u => u.type), { timeout: 15000 }).toContain('image/jpeg')
  await expect.poll(async () => (await cloudState()).rows[0]?.settings?.photos?.[1], { timeout: 15000 }).toBeTruthy()
  const st = await cloudState()
  expect(Object.values(st.rows[0].files).map(f => f.name)).toContain('grupa.png')
})
