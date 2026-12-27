// Нови неща: много водещи, водещ от снимка, редактор на кадъра, снимки/видео в кадъра, режим „На живо“.
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { startEpisode, watchErrors, photo } from './helpers.js'

const clip = { name: 'loop.webm', mimeType: 'video/webm', buffer: readFileSync(new URL('./fixtures/clip.webm', import.meta.url)) }
const settings = page => page.evaluate(() => JSON.parse(localStorage.getItem('ug-puppeteer-2') || '{}'))

// микрофон „на ужким“ (Chromium пуска тон) — без питане
test.use({
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['microphone']
})

test('галерия: нова кукла от вид, после водещ от снимка', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  await page.getByRole('button', { name: /Добави кукла/ }).first().click()
  await expect(page.getByText('Нова кукла')).toBeVisible()
  await page.getByRole('button', { name: 'Роботът' }).click()
  await expect.poll(async () => (await settings(page)).more?.[0]?.look?.head).toBe('robot')
  await expect(page.getByRole('button', { name: /Кукла 3/ }).first()).toBeVisible()

  // водещият от снимка
  await page.getByRole('button', { name: 'Смени визията на Водещ' }).click()
  await page.getByRole('button', { name: /От снимка/ }).click()
  await expect(page.getByText('Водещ от снимка')).toBeVisible()
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /Избери или пусни снимка/ }).click()])
  await fc.setFiles(photo('face.png', 480, 600, 3))
  await expect(page.getByLabel('Снимка с водачи за лицето, очите и устата')).toBeVisible()
  await page.getByRole('button', { name: 'Готово' }).click()
  await expect.poll(async () => (await settings(page)).host?.head).toBe('photo')
  errs.check()
})

test('куче от галерията — и след презареждане (визията не се губи)', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page, 'Интервю')
  await page.getByRole('button', { name: 'Смени визията на Водещ' }).click()
  await expect(page.getByText('Създания')).toBeVisible()
  await page.getByRole('button', { name: 'Кучето' }).click()
  await expect.poll(async () => (await settings(page)).host?.head).toBe('dog')
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 10_000 })
  await page.reload()
  await expect(page.locator('.ep-name')).toHaveText('Тестов епизод')
  expect((await settings(page)).host.head).toBe('dog')
  await page.locator('.settings-btn').click()
  await expect(page.getByRole('button', { name: 'Куче', exact: true })).toHaveAttribute('aria-pressed', 'true')
  errs.check()
})

test('нов епизод „на живо“: изборът в началото, микрофонът — от бутона на сцената', async ({ page }) => {
  const errs = watchErrors(page)
  await page.goto('/')
  await page.getByRole('radio', { name: /На живо/ }).click()
  await page.getByRole('button', { name: 'Започни', exact: true }).click()
  await expect(page.locator('.mode').getByRole('button', { name: 'На живо' })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.live-hint').click()
  await expect(page.getByRole('button', { name: 'Изключи микрофона: Водещ' })).toBeVisible()
  await expect(page.locator('.live-hint')).toBeHidden()
  // интервалът на живо не пуска лентата
  await page.keyboard.press('Space')
  await expect(page.locator('.live .state')).toHaveCount(0)
  errs.check()
})

test('редактор на кадъра: местене, размер, скриване', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  await page.keyboard.press('KeyE')
  await expect(page.getByText(/Щракни елемент и го влачи/)).toBeVisible()
  const box = await page.locator('canvas.cv').boundingBox()
  // логото е горе вляво
  await page.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.07)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.el-bar')).toContainText('Лого на канала')
  await expect.poll(async () => (await settings(page)).tf?.logo?.dx ?? 0).toBeGreaterThan(0.1)
  await page.locator('.el-bar').getByRole('button', { name: 'По-голямо' }).click()
  await expect.poll(async () => (await settings(page)).tf?.logo?.s).toBeGreaterThan(1)
  // стрелка — точно местене; Delete — скрива
  const before = (await settings(page)).tf.logo.dy
  await page.keyboard.press('ArrowDown')
  await expect.poll(async () => (await settings(page)).tf.logo.dy).toBeGreaterThan(before)
  await page.keyboard.press('Delete')
  await expect.poll(async () => (await settings(page)).show?.channel).toBe(false)
  // „Покажи“ в известието го връща, Delete пак го скрива
  await page.getByRole('button', { name: 'Покажи' }).click()
  await expect.poll(async () => (await settings(page)).show?.channel).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByText(/Щракни елемент и го влачи/)).toBeHidden()
  errs.check()
})

test('снимка и видео в кадъра — остават в епизода след презареждане', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  await page.locator('.settings-btn').click()
  await page.getByText('Елементи в кадъра', { exact: true }).click()
  for (const [slot, f] of [['Фон (цял кадър)', clip], ['Долу вдясно', photo('band.png', 400, 300, 2)]]) {
    await page.getByRole('button', { name: 'Добави снимка или видео' }).click()
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: slot }).click()])
    await fc.setFiles(f)
  }
  await expect.poll(async () => (await settings(page)).media?.map(m => m.kind + ':' + m.slot)).toEqual(['video:bg', 'image:br'])
  await expect(page.locator('.els .media')).toHaveCount(2)
  // изчакваме запазването на епизода
  await expect(page.locator('.saved')).toContainText('Запазено', { timeout: 10_000 })
  await page.reload()
  await expect(page.locator('.ep-name')).toHaveText('Тестов епизод')
  await page.locator('.settings-btn').click()
  await page.getByText('Елементи в кадъра', { exact: true }).click()
  await expect(page.locator('.els .media video')).toHaveCount(1)
  await expect(page.locator('.els .media img')).toHaveCount(1)
  errs.check()
})

test('пускане на снимка върху сцената: избираш ъгъл', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  const buf = photo('p.png', 300, 200, 1).buffer.toString('base64')
  const dt = await page.evaluateHandle(b64 => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const d = new DataTransfer()
    d.items.add(new File([bin], 'p.png', { type: 'image/png' }))
    return d
  }, buf)
  await page.locator('.stage-box').first().dispatchEvent('dragenter', { dataTransfer: dt })
  await page.locator('.stage-box').first().dispatchEvent('dragover', { dataTransfer: dt })
  const zone = page.locator('.zone').filter({ hasText: 'Долу вляво' })
  await expect(zone).toBeVisible()
  await zone.dispatchEvent('drop', { dataTransfer: dt })
  await expect.poll(async () => (await settings(page)).media?.map(m => m.slot)).toEqual(['bl'])
  errs.check()
})

test('на живо: микрофон, запис с пауза, после монтаж', async ({ page }) => {
  const errs = watchErrors(page)
  await startEpisode(page)
  await page.locator('.mode').getByRole('button', { name: 'На живо' }).click()
  await expect(page.getByText('Включи микрофона на поне една кукла.')).toBeVisible()
  await page.getByRole('button', { name: 'Включи микрофона: Водещ' }).click()
  await expect(page.getByText(/Говори — куклата говори с теб/)).toBeVisible()
  // микрофонът „чува“ (тонът на Chromium)
  await expect.poll(() => page.locator('.meter i').first().evaluate(el => parseFloat(el.style.width) || 0), { timeout: 8000 }).toBeGreaterThan(0)
  await page.locator('.live .rec').click()
  await expect(page.locator('.live .state')).toContainText('в ефир', { timeout: 5000 })
  await page.keyboard.press('Digit2')
  await page.getByRole('button', { name: 'Пауза' }).click()
  await expect(page.locator('.live .state')).toContainText('пауза')
  await page.getByRole('button', { name: 'Продължи' }).click()
  await page.waitForTimeout(1200)
  await page.locator('.live .rec').click()
  // видеото е готово, а гласът и действието — в епизода
  await expect(page.locator('video.vid')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('Записът е и в епизода')).toBeVisible({ timeout: 10_000 })
  await page.keyboard.press('Escape')
  await page.locator('.mode').getByRole('button', { name: 'Монтаж' }).click()
  await expect(page.locator('[data-ch="narr"] .clip')).toHaveCount(1)
  await expect(page.locator('.mk')).toHaveCount(1)
  errs.check()
})
