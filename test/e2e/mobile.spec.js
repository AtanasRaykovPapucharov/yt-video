// Телефон (Pixel 7, 412×915) и хоризонтално.
import { test, expect } from '@playwright/test'
import { startEpisode, file, watchErrors } from './helpers.js'

test('портрет: сцена, един ред бутони, раздели, менюто „Още“', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  await expect(page.locator('.q-drawer--right')).toHaveCount(0)
  const bar = page.locator('.m-controls .bar')
  const items = await bar.locator('> *:visible').evaluateAll(els => els.map(e => e.getBoundingClientRect().top))
  expect(Math.max(...items) - Math.min(...items)).toBeLessThan(20) // един ред

  await page.locator('.lanes input[type=file]').nth(1).setInputFiles(file('glas.wav', 3))
  await expect(page.locator('.clipname')).toHaveText(['glas.wav'])
  await page.getByRole('tab', { name: 'Кукловод' }).click()
  await page.getByRole('button', { name: 'Яд 4' }).click()
  await expect(page.getByRole('button', { name: 'Яд 4' })).toHaveClass(/on/)

  // по-малко важните бутони са в „Още“; диалогът „Епизоди“ е отдолу
  await page.getByRole('button', { name: 'Още', exact: true }).click()
  await page.locator('.q-menu .q-item').filter({ hasText: 'Епизоди' }).click()
  const sheet = await page.locator('.q-dialog .q-card').first().boundingBox()
  expect(sheet.y + sheet.height).toBeGreaterThan(page.viewportSize().height - 2)

  // нищо не излиза вдясно
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width)
  errs.check()
})

test('хоризонтално: сцената и пулта са един до друг', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 })
  await startEpisode(page)
  await expect(page.locator('.m.side')).toBeVisible()
  const s = await page.locator('.m-stage').boundingBox(), c = await page.locator('.m-controls').boundingBox()
  expect(c.x).toBeGreaterThanOrEqual(s.x + s.width - 1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(915)
})

test('монтаж с пръст: докосване избира, второ докосване — меню, ✂ разделя', async ({ page }) => {
  await startEpisode(page)
  await page.locator('[data-ch="narr"]').locator('xpath=preceding-sibling::div[1]').locator('input[type=file]').setInputFiles([file('glas.wav', 6)])
  const clip = page.locator('[data-ch="narr"] .clip')
  await expect(clip).toHaveCount(1)
  await page.locator('.ruler').scrollIntoViewIfNeeded()
  const r = await page.locator('.ruler').boundingBox()
  await page.touchscreen.tap(r.x + r.width * 3 / 30, r.y + r.height / 2)   // позиция 3 сек
  await expect(page.locator('.time')).toContainText('0:03')
  await page.getByRole('button', { name: 'Раздели на позицията' }).tap()
  await expect(clip).toHaveCount(2)
  const b = await clip.first().boundingBox()
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await expect(clip.first()).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(400) // второто докосване — отделно, не двойно
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await page.locator('.q-menu .q-item').filter({ hasText: 'Слей със следващия' }).tap()
  await expect(clip).toHaveCount(1)
})
