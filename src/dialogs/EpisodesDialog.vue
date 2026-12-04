<template>
  <q-dialog v-model="ui.dlg.episodes" @show="load">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="display text-h6 col">Епизоди</div>
        <q-btn unelevated no-caps color="primary" text-color="dark" icon="add" label="Нов" @click="ui.dlg.episodes = false; ui.dlg.welcome = true" />
        <q-btn flat round dense icon="close" aria-label="Затвори" class="q-ml-sm" v-close-popup />
      </q-card-section>
      <q-card-section class="q-pt-none muted small">Пазят се само в този браузър, заедно със звука. Записват се сами.</q-card-section>

      <q-list separator class="q-pb-sm">
        <q-item v-if="!list.length" class="muted">Още няма запазени епизоди.</q-item>
        <q-item v-for="ep in list" :key="ep.id" clickable :active="ep.id === ui.episode.id" active-class="cur" @click="open(ep)">
          <q-item-section avatar><q-icon :name="ep.settings?.scene === 'duo' ? 'forum' : 'record_voice_over'" /></q-item-section>
          <q-item-section>
            <q-item-label class="text-weight-medium">{{ ep.name }}</q-item-label>
            <q-item-label caption>{{ when(ep.updated) }} · {{ fmtDur(ep.dur || 0) }} · {{ tracks(ep) }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <div class="row no-wrap">
              <q-btn flat round dense icon="edit" :aria-label="'Преименувай ' + ep.name" @click.stop>
                <q-popup-edit v-slot="scope" :model-value="ep.name" auto-save buttons label-set="Готово" label-cancel="Откажи" @save="v => rename(ep, v)">
                  <q-input v-model="scope.value" dense autofocus dark maxlength="60" @keyup.enter="scope.set" />
                </q-popup-edit>
              </q-btn>
              <q-btn flat round dense icon="delete_outline" color="negative" :aria-label="'Изтрий ' + ep.name" @click.stop="askDelete(ep)" />
            </div>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>
  </q-dialog>

  <q-dialog v-model="confirm.open">
    <q-card class="dlg-sm">
      <q-card-section class="display text-h6">Да изтрия ли „{{ confirm.ep?.name }}“?</q-card-section>
      <q-card-section class="q-pt-none muted">Изтриват се настройките, действията на кукловода и звукът в браузъра. Оригиналните ти файлове не се пипат.</q-card-section>
      <q-card-actions align="right">
        <q-btn flat no-caps label="Откажи" v-close-popup />
        <q-btn unelevated no-caps color="negative" label="Изтрий" @click="doDelete" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { ui } from '@/host/settings.js'
import { listEpisodes, openEpisode, deleteEpisode, renameEpisode, saveEpisode, newEpisode } from '@/host/episodes.js'
import { fmtDur } from '@/host/util.js'

const list = ref([])
const confirm = reactive({ open: false, ep: null })

async function load () { list.value = await listEpisodes() }

async function open (ep) {
  if (ep.id === ui.episode.id) { ui.dlg.episodes = false; return }
  if (!ui.episode.saved) await saveEpisode()
  await openEpisode(ep.id)
  ui.dlg.episodes = false
}
async function rename (ep, v) { if (v.trim()) { await renameEpisode(ep.id, v.trim()); load() } }
function askDelete (ep) { confirm.ep = ep; confirm.open = true }
async function doDelete () {
  const wasCurrent = confirm.ep.id === ui.episode.id
  await deleteEpisode(confirm.ep.id)
  confirm.open = false
  await load()
  if (wasCurrent) {
    if (list.value.length) await openEpisode(list.value[0].id)
    else newEpisode('blank', { name: 'Нов епизод' })
  }
}

const NAMES = { music: 'музика', narr: 'разказ', intv: 'интервю' }
const tracks = ep => Object.keys(ep.files || {}).map(k => NAMES[k]).join(', ') || 'без звук'
function when (ts) {
  const d = new Date(ts), now = new Date()
  const time = d.toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return 'днес, ' + time
  return d.toLocaleDateString('bg-BG', { day: 'numeric', month: 'short' }) + ', ' + time
}
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 560px; max-width: 96vw; }
.dlg-sm { background: var(--panel); width: 420px; max-width: 96vw; }
.small { font-size: 13px; }
.cur { background: #2a2622; color: var(--ink); }
</style>
