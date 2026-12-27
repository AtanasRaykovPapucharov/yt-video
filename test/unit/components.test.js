// Vue компоненти с Quasar: какво се вижда и какво правят бутоните.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import ExprFace from '@/components/ExprFace.vue'
import TransportBar from '@/components/TransportBar.vue'
import PuppeteerPanel from '@/components/PuppeteerPanel.vue'
import PerfLane from '@/components/PerfLane.vue'
import TrackLane from '@/components/TrackLane.vue'
import SettingsPanel from '@/components/SettingsPanel.vue'
import ElementsPanel from '@/components/ElementsPanel.vue'
import LivePanel from '@/components/LivePanel.vue'
import { ui, S, P } from '@/host/settings.js'
import { setEvents } from '@/host/performance.js'
import { clearAll } from '@/host/mixer.js'
import { setLocale } from '@/i18n/index.js'

beforeEach(() => {
  clearAll()
  setEvents([])
  S.scene = 'solo'
  Object.assign(ui, { puppet: 'host', exp: { host: 'calm', guest: 'calm' }, gaze: 'auto', hb: false, lower: true, take: false, recording: false, countdown: 0, dur: 0, pos: 0, status: '' })
  document.body.innerHTML = ''
})
const btn = (w, name) => w.findAll('button').find(b => (b.attributes('aria-label') || b.text()).includes(name))

describe('ExprFace', () => {
  it('при яд вътрешните краища на веждите са по-ниско', () => {
    const w = mount(ExprFace, { props: { exp: 'angry' } })
    const [left] = w.findAll('path')
    const [, x1, y1, x2, y2] = left.attributes('d').match(/M([\d.-]+) ([\d.-]+) L([\d.-]+) ([\d.-]+)/).map(Number)
    expect(x2).toBeGreaterThan(x1)      // вътрешният край е към средата
    expect(y2).toBeGreaterThan(y1)      // и е по-ниско
  })
  it('при изненада устата е отворена (запълнена)', () => {
    const w = mount(ExprFace, { props: { exp: 'surp' } })
    expect(w.findAll('path').at(-1).attributes('fill')).toBe('currentColor')
  })
})

describe('TransportBar', () => {
  it('без звук пускането е заключено; дубълът се включва', async () => {
    const w = mount(TransportBar)
    expect(btn(w, 'Пусни').attributes('disabled')).toBeDefined()
    await btn(w, 'Дубъл').trigger('click')
    expect(ui.take).toBe(true)
    expect(w.text()).toContain('Пусни лентата и действай')
    await btn(w, 'Дубъл').trigger('click')
  })
  it('показва позицията и дължината', async () => {
    ui.dur = 95; ui.pos = 61.25
    const w = mount(TransportBar)
    expect(w.find('.time').text()).toBe('1:01.3 / 1:35')
  })
})

describe('PuppeteerPanel', () => {
  it('гостът е заключен при соло; изражението отива на водещия', async () => {
    const w = mount(PuppeteerPanel)
    expect(w.findAll('.who-btn')[1].attributes('disabled')).toBeDefined()
    await w.findAll('.pad-btn')[3].trigger('click') // Яд
    expect(ui.exp.host).toBe('angry')
    expect(w.findAll('.pad-btn')[3].classes()).toContain('on')
  })
  it('при интервю се избира гостът и бутоните управляват него', async () => {
    S.scene = 'duo'
    const w = mount(PuppeteerPanel)
    await w.findAll('.who-btn')[1].trigger('click')
    expect(ui.puppet).toBe('guest')
    await w.findAll('.pad-btn')[1].trigger('click')
    expect(ui.exp).toEqual({ host: 'calm', guest: 'smile' })
    expect(w.text()).toContain('Изражение · гост')
  })
  it('хедбенг и лента', async () => {
    const w = mount(PuppeteerPanel)
    await btn(w, 'Хедбенг').trigger('click')
    expect(ui.hb).toBe(true)
    await btn(w, 'Лента').trigger('click')
    expect(ui.lower).toBe(false)
  })
})

describe('PerfLane', () => {
  it('празна — подсказка; с маркери — брой и по един бутон на маркер', async () => {
    let w = mount(PerfLane, { props: { len: 30 } })
    expect(w.text()).toContain('Включи Дубъл, пусни лентата')
    setEvents([{ t: 3, type: 'exp', who: 'host', v: 'smile' }, { t: 15, type: 'hb', v: true }])
    w = mount(PerfLane, { props: { len: 30 } })
    expect(w.text()).toContain('2 действия')
    const mk = w.findAll('.mk')
    expect(mk).toHaveLength(2)
    expect(mk[0].attributes('style')).toContain('left: 10%')
    expect(mk[1].attributes('aria-label')).toBe('Хедбенг: старт в 0:15.0')
  })
})

describe('TrackLane', () => {
  it('празна пътечка кани за файл; заглушаването се превключва', async () => {
    const w = mount(TrackLane, { props: { id: 'music', icon: 'music_note', len: 30 } })
    expect(w.text()).toContain('Пусни файлове тук или')
    await btn(w, 'Заглуши Музика').trigger('click')
    expect(S.mix.music.mute).toBe(true)
    await nextTick()
    expect(btn(w, 'Пусни звука на Музика')).toBeTruthy()
    S.mix.music.mute = false
  })
  it('клиповете стоят на мястото си в изгледа; извън него не се показват', async () => {
    const { addFiles } = await import('@/host/mixer.js')
    await addFiles('narr', [new File([new Uint8Array(8)], 'glas.wav', { type: 'audio/wav' }), new File([new Uint8Array(8)], 'vtori.wav', { type: 'audio/wav' })])
    const C = await import('@/host/clips.js')
    C.moveClip(S.tracks.narr[0].id, 6)  // glas: 6–10, vtori: 4–8 → подредба по начало
    const w = mount(TrackLane, { props: { id: 'narr', icon: 'mic', voice: true, from: 0, len: 20 } })
    await nextTick()
    const clips = w.findAll('.clip')
    expect(clips.map(c => c.find('.clipname').text())).toEqual(['vtori.wav', 'glas.wav'])
    expect(clips[0].attributes('style')).toContain('left: 20%')
    expect(clips[0].attributes('style')).toContain('width: 20%')
    await w.setProps({ from: 9, len: 2 })      // приближено: виждат се 9–11 сек
    expect(w.findAll('.clip').map(c => c.find('.clipname').text())).toEqual(['glas.wav'])
    expect(w.find('.clip').attributes('style')).toContain('left: -150%')
  })

  it('щракване избира клипа; десен бутон отваря менюто с разделяне, сливане и изтриване', async () => {
    const { addFiles, seek } = await import('@/host/mixer.js')
    await addFiles('narr', [new File([new Uint8Array(8)], 'glas.wav', { type: 'audio/wav' })])
    ui.sel = ''
    seek(1)
    const w = mount(TrackLane, { props: { id: 'narr', icon: 'mic', voice: true, len: 10 }, attachTo: document.body })
    await nextTick()
    const clip = w.find('.clip')
    await clip.trigger('pointerdown', { button: 0, clientX: 5, clientY: 5, pointerType: 'mouse' })
    window.dispatchEvent(new Event('pointerup'))
    expect(ui.sel).toBe(S.tracks.narr[0].id)
    await clip.trigger('contextmenu', { clientX: 10 })
    await flushPromises()
    const items = [...document.querySelectorAll('.q-menu .q-item')].map(n => n.textContent)
    expect(items.some(x => x.includes('Раздели тук'))).toBe(true)
    expect(items.some(x => x.includes('Изтрий и придърпай'))).toBe(true)
    ;[...document.querySelectorAll('.q-menu .q-item')].find(n => n.textContent.includes('Раздели тук')).click()
    await flushPromises()
    expect(S.tracks.narr.map(c => [c.start, c.out])).toEqual([[0, 1], [1, 4]])
    w.unmount()
  })
})

describe('SettingsPanel', () => {
  it('смяната на езика превежда панела и се запомня', async () => {
    const w = mount(SettingsPanel)
    expect(w.text()).toContain('Настройки')
    setLocale('en')
    await nextTick()
    expect(w.text()).toContain('Settings')
    expect(w.text()).toContain('Puppets')
    expect(P.lang).toBe('en')
  })
})

describe('ElementsPanel', () => {
  it('всеки елемент има ключ за показване; преместеният — бутон за връщане', async () => {
    S.tf = { logo: { dx: 0.1, dy: 0, s: 1.5 } }
    S.show.wall = true
    const w = mount(ElementsPanel)
    expect(w.text()).toContain('Лого на канала')
    expect(w.text()).toContain('Неонов надпис')
    expect(w.text()).toContain('150%')
    const neon = w.findAll('[role="switch"]').find(x => (x.attributes('aria-label') || '').includes('Неонов надпис'))
    await neon.trigger('click')
    expect(S.show.wall).toBe(false)
    await btn(w, 'Върни мястото и размера').trigger('click')
    expect(S.tf.logo).toBeUndefined()
    S.show.wall = true
  })
  it('щракване на име избира елемента на сцената', async () => {
    const w = mount(ElementsPanel)
    await w.findAll('.el-name').find(b => b.text().includes('Лента с надписи')).trigger('click')
    expect(ui.edit).toBe(true)
    expect(ui.elSel).toBe('lower')
    ui.edit = false; ui.elSel = ''
  })
})

describe('LivePanel', () => {
  it('карта с микрофон за всяка кукла; без микрофон подсказва', async () => {
    S.more = [null, null]
    const w = mount(LivePanel)
    expect(w.findAll('.mic:not(.add)')).toHaveLength(2)
    expect(w.text()).toContain('Включи микрофона на поне една кукла')
    expect(btn(w, 'Запис на живо')).toBeTruthy()
    expect(btn(w, 'Включи микрофона: Водещ')).toBeTruthy()
    w.unmount()
  })
})

describe('диалози', () => {
  it('WelcomeDialog: полетата за гост са само при „Интервю“, „Започни“ създава епизод', async () => {
    ui.episode.id = ''
    ui.dlg.welcome = true
    const { default: WelcomeDialog } = await import('@/dialogs/WelcomeDialog.vue')
    const w = mount(WelcomeDialog, { attachTo: document.body })
    await flushPromises()
    const body = () => document.body.textContent
    expect(body()).toContain('Какво правим днес')
    expect(body()).not.toContain('Име на госта')
    const radios = [...document.querySelectorAll('[role=radio]')]
    radios[1].click(); await nextTick()
    expect(body()).toContain('Име на госта')
    ;[...document.querySelectorAll('button')].find(b => b.textContent.includes('Започни')).click()
    await flushPromises(); await new Promise(r => setTimeout(r, 120))
    expect(S.scene).toBe('duo')
    expect(ui.episode.name).toBe('Интервю')
    expect(ui.dlg.welcome).toBe(false)
    w.unmount()
  })

  it('AccountDialog: имейл → код → вход; грешка се показва', async () => {
    vi.resetModules()
    const sendLink = vi.fn(async () => {}), verifyCode = vi.fn(async (e, c) => { if (c !== '123456') throw new Error('Невалиден код') })
    vi.doMock('@/host/cloud.js', () => ({ sendLink, verifyCode, signOut: vi.fn() }))
    vi.doMock('@/host/episodes.js', () => ({ syncAll: vi.fn() }))
    const { default: AccountDialog } = await import('@/dialogs/AccountDialog.vue')
    const s = await import('@/host/settings.js')
    s.ui.cloud.user = null
    s.ui.dlg.account = true
    const w = mount(AccountDialog, { attachTo: document.body })
    await flushPromises()
    const input = document.querySelector('input[type=email]')
    input.value = 'mc@example.com'; input.dispatchEvent(new Event('input'))
    document.querySelector('form').dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(sendLink).toHaveBeenCalledWith('mc@example.com')
    expect(document.body.textContent).toContain('Пратихме линк на mc@example.com')
    const code = document.querySelector('input[inputmode=numeric]')
    code.value = '000000'; code.dispatchEvent(new Event('input'))
    await nextTick()
    document.querySelectorAll('form')[0].dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(document.body.textContent).toContain('Невалиден код')
    w.unmount()
  })
})
