// Двата езика: превключване, запомняне, html lang, кирилицата в кадъра остава българска.
import { test, expect } from '@playwright/test'
import { startEpisode } from './helpers.js'

test('БГ по подразбиране → EN → запомня се → обратно', async ({ page }) => {
  await startEpisode(page)
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('bg')
  await expect(page.locator('.export')).toHaveText(/Изнеси видео/)
  await page.locator('header .lang').getByText('EN').click()
  await expect(page.locator('.export')).toHaveText(/Export video/)
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')
  await expect(page.locator('canvas.cv')).toHaveAttribute('lang', 'bg')
  await page.reload()
  await expect(page.locator('.export')).toHaveText(/Export video/)
  // вътрешните надписи на Quasar също са преведени
  await page.locator('.ep').click()
  await expect(page.locator('.q-popup-edit').getByRole('button', { name: 'Cancel' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('header .lang').getByText('БГ').click()
  await expect(page.locator('.export')).toHaveText(/Изнеси видео/)
})

test('само два езика', async ({ page }) => {
  await startEpisode(page)
  await expect(page.locator('header .lang button')).toHaveText(['БГ', 'EN'])
})
