// Подредбата на компютър: чекмеджета, хедър, разделител.
import { test, expect } from '@playwright/test'
import { startEpisode, watchErrors } from './helpers.js'

test.beforeEach(async ({ page }) => { await startEpisode(page) })
const box = l => l.boundingBox()

test('бутонът за настройки е вляво от логото и отваря лявото чекмедже', async ({ page }) => {
  const errs = watchErrors(page)
  const btn = page.getByRole('button', { name: 'Настройки', exact: true })
  const b = await box(btn), logo = await box(page.locator('.logo'))
  expect(b.x + b.width).toBeLessThanOrEqual(logo.x + 1)

  const left = page.locator('.q-drawer--left')
  await expect(left).toBeHidden()
  await btn.click()
  await expect(left).toBeVisible()
  expect((await box(left)).x).toBeLessThan(5)
  await expect(btn).toHaveAttribute('aria-expanded', 'true')

  // затварящият бутон е фиксиран: не се мести при превъртане
  const close = page.getByRole('button', { name: 'Затвори настройките' })
  const y0 = (await box(close)).y
  await left.locator('.q-scrollarea').hover()
  await page.mouse.wheel(0, 2000); await page.waitForTimeout(300)
  expect(Math.abs((await box(close)).y - y0)).toBeLessThan(1)
  await page.keyboard.press('Escape')
  await expect(left).toBeHidden()
  errs.check()
})

test('кукловодът е отворен вдясно; епизоди/нов/миниатюра са в средата', async ({ page }) => {
  const right = page.locator('.q-drawer--right')
  await expect(right).toBeVisible()
  const r = await box(right)
  expect(r.x + r.width).toBeGreaterThan(1435)
  await expect(right.getByText('Изражение')).toBeVisible()
  const c = await box(page.locator('.center'))
  expect(Math.abs(c.x + c.width / 2 - 720)).toBeLessThan(3)
})

test('разделителят мени височината на сцената и се запомня', async ({ page }) => {
  const sep = await box(page.locator('.q-splitter__separator'))
  const h0 = (await box(page.locator('.frame'))).height
  await page.mouse.move(sep.x + sep.width / 2, sep.y + 4); await page.mouse.down()
  await page.mouse.move(sep.x + sep.width / 2, sep.y - 150, { steps: 8 }); await page.mouse.up()
  const h1 = (await box(page.locator('.frame'))).height
  expect(h1).toBeLessThan(h0 - 50)
  await page.reload()
  await expect(page.locator('.frame')).toBeVisible()
  expect(Math.abs((await box(page.locator('.frame'))).height - h1)).toBeLessThan(4)
})

test('всички скролери имат стила от чекмеджето', async ({ page }) => {
  const w = await page.evaluate(() => {
    const el = document.querySelector('.lanes') || document.body
    return getComputedStyle(el, '::-webkit-scrollbar').width
  })
  expect(w).toBe('10px')
})
