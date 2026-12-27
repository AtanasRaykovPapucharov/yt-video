// Облакът срещу фалшив Supabase: вход с код, качване, второ „устройство“, изтриване само от облака.
import { test, expect } from '@playwright/test'
import { startEpisode, file, resetCloud, cloudState, failUploads } from './helpers.js'

test.beforeEach(resetCloud)

async function signIn (page) {
  await page.getByRole('button', { name: 'Профил и облак' }).click()
  await page.getByLabel('Имейл').fill('mc@example.com')
  await page.getByRole('button', { name: 'Прати ми линк за вход' }).click()
  await page.getByLabel('Код от писмото').fill('000000')
  await page.getByRole('button', { name: 'Влез', exact: true }).click()
  await expect(page.locator('.q-dialog [role=alert]').filter({ hasText: /код|code/i }).first()).toBeVisible()
  await page.getByLabel('Код от писмото').fill('123456')
  await page.getByRole('button', { name: 'Влез', exact: true }).click()
  await expect(page.locator('.q-dialog')).toContainText('mc@example.com')
  await page.keyboard.press('Escape')
}

// контекстите, отворени в теста, се затварят след него — иначе сцените им рисуват и бавят следващите тестове
const opened = []
test.afterEach(async () => { for (const c of opened.splice(0)) await c.close().catch(() => {}) })
const newPage = async browser => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); opened.push(c); return c.newPage() }

test('два браузъра, един профил', async ({ browser }) => {
  test.setTimeout(150_000) // два браузъра със сцени наведнъж — бавно на машина без GPU
  const A = await newPage(browser)
  await startEpisode(A, 'Интервю', 'Облачен')
  const ins = A.locator('.lanes input[type=file]')
  await ins.nth(0).setInputFiles(file('muzika.wav', 4, 110))
  await ins.nth(1).setInputFiles(file('glas.wav', 3, 220))
  await expect(A.locator('.clipname')).toHaveCount(2)
  expect((await cloudState()).rows).toHaveLength(0)

  await signIn(A)
  await expect.poll(async () => { const s = await cloudState(); return [s.files.length, s.rows.length] }, { timeout: 15000 }).toEqual([2, 1])
  let st = await cloudState()
  expect(st.rows[0]).toMatchObject({ name: 'Облачен' })
  expect(st.uploads.every(u => u.magic === 'RIFF')).toBe(true)
  await expect(A.locator('.saved')).toContainText('В облака', { timeout: 10000 })

  // провалено качване → „само тук“ → следващата промяна оправя
  await failUploads(1)
  await ins.nth(2).setInputFiles(file('gost.wav', 2, 330))
  await expect(A.locator('.saved')).toContainText('Само локално', { timeout: 15000 })
  await A.locator('.ep').click()
  await A.locator('.q-popup-edit input').fill('Облачен 2'); await A.keyboard.press('Enter')
  await expect.poll(async () => (await cloudState()).rows[0]?.name, { timeout: 15000 }).toBe('Облачен 2')
  st = await cloudState()
  expect(Object.values(st.rows[0].files).map(f => f.name).sort()).toEqual(['glas.wav', 'gost.wav', 'muzika.wav'])
  expect(Object.values(st.rows[0].settings.tracks).flat()).toHaveLength(3)

  // второ устройство
  const B = await newPage(browser)
  await B.goto('/')
  await B.getByRole('button', { name: 'Само разгледай' }).click()
  await signIn(B)
  await B.getByRole('button', { name: 'Епизоди' }).click()
  const item = B.locator('.q-dialog .q-item').filter({ hasText: 'Облачен 2' })
  await item.click()
  await expect(B.locator('.ep-name')).toHaveText('Облачен 2')
  await expect(B.locator('.clipname')).toHaveText(['muzika.wav', 'glas.wav', 'gost.wav'])

  // изтриване само от облака
  await B.getByRole('button', { name: 'Епизоди' }).click()
  await B.getByRole('button', { name: 'Изтрий Облачен 2', exact: true }).click()
  await B.getByRole('radio', { name: 'Само от облака' }).click()
  await B.getByRole('button', { name: 'Изтрий', exact: true }).click()
  // в облака остава само пробният епизод на B (качен при входа); изтритият го няма, звукът му — също
  await expect.poll(async () => (await cloudState()).rows.map(r => r.name)).not.toContain('Облачен 2')
  expect((await cloudState()).files.filter(f => f.includes(st.rows.find(r => r.name === 'Облачен 2').id))).toEqual([])
  await expect(B.locator('.q-dialog .q-item').filter({ hasText: 'Облачен 2' })).toHaveCount(1)
  expect((await cloudState()).log.filter(l => l.includes('UNHANDLED'))).toEqual([])
})
