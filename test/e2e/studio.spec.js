// Студиото на компютър: звук → дубъл → маркери → отмяна → запазване.
import { test, expect } from '@playwright/test'
import { startEpisode, file, watchErrors } from './helpers.js'

test('цял епизод: пътечки, дубъл, отмяна/повторение, презареждане', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page, 'Разказ', 'Епизод с дубъл')
  const inputs = page.locator('.lanes input[type=file]')
  await inputs.nth(0).setInputFiles(file('muzika.wav', 6, 110))
  await inputs.nth(1).setInputFiles(file('glas.wav', 4, 220))
  await expect(page.locator('.clipname')).toHaveText(['muzika.wav', 'glas.wav'])
  await expect(page.locator('.time')).toContainText('/ 0:06')

  // дубъл с клавиатурата: R, интервал, 2 (усмивка), 3 (смях), интервал, R
  await page.locator('canvas.cv').click()
  await page.keyboard.press('KeyR')
  await expect(page.locator('.bar').getByRole('button', { name: 'Дубъл' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await page.waitForTimeout(500)
  await page.keyboard.press('Digit2'); await page.waitForTimeout(400)
  await page.keyboard.press('Digit3'); await page.waitForTimeout(300)
  await page.keyboard.press('Space'); await page.keyboard.press('KeyR')
  const marks = page.locator('.mk')
  await expect(marks).toHaveCount(2)

  // изтриване от менюто на маркера → отмяна → повторение
  await marks.first().click()
  await page.locator('.q-menu .q-item').filter({ hasText: 'Изтрий' }).click()
  await expect(marks).toHaveCount(1)
  await page.keyboard.press('Control+z'); await expect(marks).toHaveCount(2)
  await page.keyboard.press('Control+Shift+z'); await expect(marks).toHaveCount(1)

  // записва се само; след презареждане всичко е там
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  await page.reload()
  await expect(page.locator('.ep-name')).toHaveText('Епизод с дубъл')
  await expect(page.locator('.clipname')).toHaveText(['muzika.wav', 'glas.wav'])
  await expect(marks).toHaveCount(1)
  errs.check()
})

test('епизоди: нов, превключване, изтриване', async ({ page }) => {
  await startEpisode(page, 'Разказ', 'Първи')
  await page.locator('.lanes input[type=file]').nth(1).setInputFiles(file('a.wav', 2))
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })
  await page.getByRole('button', { name: 'Нов епизод' }).click()
  await page.getByRole('radio', { name: 'Интервю' }).click()
  await page.getByLabel('Име на епизода').fill('Втори')
  await page.getByRole('button', { name: 'Започни', exact: true }).click()
  await expect(page.locator('.ep-name')).toHaveText('Втори')
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 8000 })

  await page.getByRole('button', { name: 'Епизоди' }).click()
  const dlg = page.locator('.q-dialog')
  // описанието казва кои пътечки имат звук (не вътрешните id-та на файловете)
  await expect(dlg.locator('.q-item').filter({ hasText: 'Първи' })).toContainText('разказ')
  await expect(dlg.locator('.q-item').filter({ hasText: 'Втори' })).toContainText('без звук')
  await expect(dlg).not.toContainText('track.')
  await dlg.locator('.q-item').filter({ hasText: 'Първи' }).click()
  await expect(page.locator('.ep-name')).toHaveText('Първи')
  await expect(page.locator('.clipname')).toHaveText(['a.wav'])

  await page.getByRole('button', { name: 'Епизоди' }).click()
  await dlg.getByRole('button', { name: 'Изтрий Втори', exact: true }).click()
  await page.getByRole('button', { name: 'Изтрий', exact: true }).click()
  await expect(dlg.locator('.q-item').filter({ hasText: 'Втори' })).toHaveCount(0)
})

test('бърз клип: три стъпки', async ({ page }) => {
  await page.goto('/#/quick')
  await expect(page.getByText('Бърз клип').first()).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Избери запис' }).click()
  await (await chooser).setFiles(file('glas.wav', 3))
  await page.getByRole('button', { name: 'Нататък' }).click()
  await expect(page.getByLabel('За коя група')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Нататък' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Нататък' }).click()
  await expect(page.getByRole('button', { name: 'Изнеси видео' })).toBeVisible()
})
