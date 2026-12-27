<template>
  <q-dialog :position="$q.screen.lt.sm ? 'bottom' : 'standard'" v-model="ui.dlg.episodes" @show="load">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="display text-h6 col">{{ t('eps.title') }}</div>
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="add" :label="t('layout.new')" @click="ui.dlg.episodes = false; ui.dlg.welcome = true" />
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" class="q-ml-sm" v-close-popup />
      </q-card-section>
      <q-card-section class="q-pt-none muted small">
        {{ ui.cloud.user ? t('eps.leadCloud', { email: ui.cloud.user.email }) : t('eps.leadLocal') }}
        <a v-if="ui.cloud.enabled && !ui.cloud.user" href="#" class="link" @click.prevent="ui.dlg.account = true">{{ t('cloud.signInTip') }}</a>
      </q-card-section>

      <q-linear-progress v-if="loading" indeterminate color="primary" />
      <q-list separator class="q-pb-sm">
        <q-item v-if="!loading && !list.length" class="muted">{{ t('eps.none') }}</q-item>
        <q-item v-for="ep in list" :key="ep.id" clickable :active="ep.id === ui.episode.id" active-class="cur" :disable="opening" @click="open(ep)">
          <q-item-section avatar><q-icon :name="ep.settings?.scene === 'duo' ? 'forum' : 'record_voice_over'" /></q-item-section>
          <q-item-section>
            <q-item-label class="text-weight-medium">{{ ep.name || t('layout.untitled') }}</q-item-label>
            <q-item-label caption>{{ when(ep.updated) }} · {{ fmtDur(ep.dur || 0) }} · {{ tracks(ep) }}</q-item-label>
          </q-item-section>
          <q-item-section v-if="ui.cloud.user" side>
            <q-icon :name="whereIcon(ep.where)" size="18px" :color="ep.where === 'both' ? 'positive' : 'grey-6'">
              <q-tooltip>{{ t('eps.where.' + ep.where) }}</q-tooltip>
            </q-icon>
          </q-item-section>
          <q-item-section side>
            <div class="row no-wrap">
              <q-btn flat round dense icon="edit" :aria-label="t('eps.rename', { name: ep.name })" @click.stop>
                <q-popup-edit v-slot="scope" :model-value="ep.name" auto-save buttons :label-set="t('common.done')" :label-cancel="t('common.cancel')" @save="v => rename(ep, v)">
                  <q-input v-model="scope.value" dense autofocus dark maxlength="60" @keyup.enter="scope.set" />
                </q-popup-edit>
              </q-btn>
              <q-btn flat round dense icon="delete_outline" color="negative" :aria-label="t('eps.delete', { name: ep.name })" @click.stop="askDelete(ep)" />
            </div>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>
  </q-dialog>

  <q-dialog v-model="confirm.open">
    <q-card class="dlg-sm">
      <q-card-section class="display text-h6">{{ t('eps.deleteQ', { name: confirm.ep?.name }) }}</q-card-section>
      <q-card-section class="q-pt-none muted">{{ t('eps.deleteText') }}</q-card-section>
      <q-card-section v-if="confirm.ep?.where === 'both'" class="q-pt-none">
        <q-option-group v-model="confirm.where" :options="whereOpts" color="negative" dense />
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps :label="t('common.cancel')" v-close-popup />
        <q-btn unelevated no-caps color="negative" :label="t('common.delete')" @click="doDelete" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ui } from '@/host/settings.js'
import { listEpisodes, openEpisode, deleteEpisode, renameEpisode, saveEpisode, newEpisode } from '@/host/episodes.js'
import { chName, CHANNELS } from '@/host/mixer.js'
import { fmtDur } from '@/host/util.js'

const { t, locale } = useI18n()
const list = ref([])
const loading = ref(false)
const opening = ref(false)
const confirm = reactive({ open: false, ep: null, where: 'both' })
const whereOpts = computed(() => [
  { label: t('eps.delBoth'), value: 'both' },
  { label: t('eps.delLocal'), value: 'local' },
  { label: t('eps.delCloud'), value: 'cloud' }
])

async function load () {
  loading.value = true
  try { list.value = await listEpisodes() } finally { loading.value = false }
}

async function open (ep) {
  if (ep.id === ui.episode.id) { ui.dlg.episodes = false; return }
  opening.value = true
  try {
    if (!ui.episode.saved) await saveEpisode()
    await openEpisode(ep.id)
    ui.dlg.episodes = false
  } finally { opening.value = false }
}
async function rename (ep, v) { if (v.trim()) { await renameEpisode(ep.id, v.trim()); load() } }
function askDelete (ep) { confirm.ep = ep; confirm.where = ep.where === 'cloud' ? 'cloud' : ep.where === 'local' ? 'local' : 'both'; confirm.open = true }
async function doDelete () {
  const ep = confirm.ep, where = confirm.where
  const wasCurrent = ep.id === ui.episode.id && where !== 'cloud'
  await deleteEpisode(ep.id, where)
  confirm.open = false
  await load()
  if (wasCurrent) {
    const next = list.value.find(e => e.where !== 'cloud') || list.value[0]
    if (next) await openEpisode(next.id)
    else newEpisode('blank', { name: t('layout.newEpisode') })
  }
}

const whereIcon = w => ({ both: 'cloud_done', cloud: 'cloud', local: 'computer' })[w] || 'computer'
const PIC = /\.(jpe?g|png|webp|gif|avif|heic)$/i
/** Кои пътечки имат клипове (стар епизод: ключовете на файловете са пътечки) + колко снимки. */
function tracks (ep) {
  const names = Object.values(ep.files || {}), pics = names.filter(n => PIC.test(n)).length
  const tr = ep.settings?.tracks
  const chs = tr ? CHANNELS.filter(c => tr[c]?.length) : Object.keys(ep.files || {}).filter(k => CHANNELS.includes(k))
  const parts = []
  if (chs.length) parts.push(chs.map(c => chName(c).toLowerCase()).join(', '))
  else if (names.length > pics) parts.push(t('eps.files', names.length - pics)) // само в облака: няма данни за пътечките
  if (pics) parts.push(t('eps.photos', pics))
  return parts.join(' · ') || t('eps.noAudio')
}
function when (ts) {
  const d = new Date(ts), now = new Date(), loc = locale.value === 'en' ? 'en-GB' : 'bg-BG'
  const time = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return t('eps.today') + ', ' + time
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short' }) + ', ' + time
}
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 580px; max-width: 96vw; }
.dlg-sm { background: var(--panel); width: 440px; max-width: 96vw; }
.small { font-size: 13px; }
.link { color: var(--acc); margin-left: 4px; }
.cur { background: #2a2622; color: var(--ink); }
</style>
