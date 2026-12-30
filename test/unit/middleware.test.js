// @vitest-environment node
// Пазачът на Game Book Hub (middleware.js): кой минава, кой се пренасочва, какво става без настройки.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { SignJWT } from 'jose'
import middleware from '../../middleware.js'

const SECRET = 'тайна-за-тестове-0123456789abcdef'
const env = { BOOK_SLUG: 'ynderground', HUB_URL: 'https://hub.example', BOOK_TOKEN_SECRET: SECRET }
const page = (url, headers = {}) => new Request(url, { headers: { accept: 'text/html', ...headers } })
const asset = (url, headers = {}) => new Request(url, { headers: { accept: '*/*', 'sec-fetch-dest': 'script', ...headers } })
const passed = r => r.headers.get('x-middleware-next') === '1'
const sign = (claims, exp = '2m') => new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setIssuer('game-book-hub')
  .setAudience('ynderground').setSubject('user-1').setIssuedAt().setExpirationTime(exp).sign(new TextEncoder().encode(SECRET))

beforeEach(() => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('пазачът', () => {
  it('без настройки — ясна грешка 500 с имената на липсващите', async () => {
    vi.stubEnv('BOOK_TOKEN_SECRET', '')
    const r = await middleware(page('https://yt.example/'))
    expect(r.status).toBe(500)
    expect(await r.text()).toContain('BOOK_TOKEN_SECRET')
  })

  it('изключен (Preview) — пуска всичко, но маха пропуска от адреса', async () => {
    vi.stubEnv('GBH_GUARD_DISABLED', 'true')
    expect(passed(await middleware(page('https://yt.example/')))).toBe(true)
    const r = await middleware(page('https://yt.example/?gbh_token=abc&x=1'))
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('https://yt.example/?x=1')
  })

  it('пропуск от хъба → бисквитка за сесията и чист адрес', async () => {
    const tok = await sign({ typ: 'handoff', sx: Math.floor(Date.now() / 1000) + 3600 })
    const r = await middleware(page(`https://yt.example/?gbh_token=${tok}`))
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('https://yt.example/')
    expect(r.headers.get('set-cookie')).toMatch(/^gbh_session=.+; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax/)
  })

  it('чужд или изтекъл пропуск → обратно в библиотеката на хъба', async () => {
    const r = await middleware(page('https://yt.example/?gbh_token=не.е.jwt'))
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('https://hub.example/library?error=book_access&book=ynderground')
  })

  it('валидна сесия — минава; без сесия — страницата към хъба, файлът — 401', async () => {
    const session = await sign({ typ: 'session' }, '1h')
    expect(passed(await middleware(page('https://yt.example/', { cookie: `a=1; gbh_session=${session}` })))).toBe(true)
    const r = await middleware(page('https://yt.example/#/quick'))
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toMatch(/^https:\/\/hub\.example\/play\/ynderground/)
    expect((await middleware(asset('https://yt.example/assets/app.js'))).status).toBe(401)
  })

  it('регресия: повредена бисквитка не дава 500, а се смята за липсваща', async () => {
    const r = await middleware(page('https://yt.example/', { cookie: 'gbh_session=%E0%A4%A' }))
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toMatch(/hub\.example\/play\/ynderground/)
  })
})
