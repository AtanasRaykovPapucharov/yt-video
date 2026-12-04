<template>
  <q-dialog v-model="ui.dlg.welcome" :persistent="!ui.episode.id" :maximized="$q.screen.lt.sm">
    <q-card class="dlg">
      <q-card-section class="row items-start no-wrap">
        <div class="col">
          <div class="display text-h5">{{ ui.episode.id ? 'Нов епизод' : 'Здрасти! Какво правим днес?' }}</div>
          <div class="muted q-mt-xs">Избери вид — пътечките и кадърът се нагласят сами. Визията на куклите остава.</div>
        </div>
        <q-btn v-if="ui.episode.id" flat round dense icon="close" aria-label="Затвори" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none">
        <router-link v-if="$q.screen.lt.md" to="/quick" class="quick" @click="P.welcomed = true; ui.dlg.welcome = false">
          <q-icon name="bolt" size="26px" />
          <span><b>На телефон? Бърз клип</b><br><small>3 стъпки: глас, визия, видео. Без пътечки.</small></span>
          <q-icon name="arrow_forward" />
        </router-link>
        <div class="tpls" role="radiogroup" aria-label="Вид епизод">
          <button
            v-for="t in TEMPLATES" :key="t.id" type="button" class="tpl" :class="{ on: tpl === t.id }"
            role="radio" :aria-checked="tpl === t.id ? 'true' : 'false'" @click="tpl = t.id"
          >
            <q-icon :name="t.icon" size="26px" />
            <b class="display">{{ t.title }}</b>
            <span>{{ t.text }}</span>
          </button>
        </div>

        <div class="row q-col-gutter-sm q-mt-md">
          <div class="col-12">
            <q-input v-model="f.name" filled dense dark label="Име на епизода" :placeholder="current.title" maxlength="60" />
          </div>
          <template v-if="tpl !== 'blank'">
            <div class="col-12 col-sm-6"><q-input v-model="f.band" filled dense dark label="За коя група" maxlength="40" /></div>
            <div class="col-12 col-sm-6"><q-input v-model="f.info" filled dense dark label="Жанр, град, година" maxlength="48" /></div>
          </template>
          <template v-if="tpl === 'intv'">
            <div class="col-12 col-sm-6"><q-input v-model="f.guestName" filled dense dark label="Име на госта" maxlength="40" /></div>
            <div class="col-12 col-sm-6"><q-input v-model="f.guestRole" filled dense dark label="Роля (напр. вокал)" maxlength="48" /></div>
          </template>
        </div>
        <p v-if="tpl === 'review'" class="note">Гласът ти ще започне на 10-ата секунда — после го местиш с влачене по пътечката.</p>
      </q-card-section>

      <q-card-actions class="q-px-md q-pb-md">
        <q-space />
        <q-btn v-if="!ui.episode.id" flat no-caps label="Само разгледай" color="grey-5" @click="explore" />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon-right="arrow_forward" label="Започни" @click="create" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useQuasar } from 'quasar'
import { S, P, ui } from '@/host/settings.js'
import { TEMPLATES, newEpisode } from '@/host/episodes.js'

const $q = useQuasar()
const tpl = ref('narr')
const f = reactive({ name: '', band: '', info: '', guestName: '', guestRole: '' })
const current = computed(() => TEMPLATES.find(t => t.id === tpl.value))

// при отваряне: предложи текущите имена
watch(() => ui.dlg.welcome, open => {
  if (!open) return
  Object.assign(f, { name: '', band: S.band, info: S.info, guestName: S.guestName, guestRole: S.guestRole })
})

function create () {
  const fields = { name: f.name }
  if (tpl.value !== 'blank') Object.assign(fields, { band: f.band, info: f.info })
  if (tpl.value === 'intv') Object.assign(fields, { guestName: f.guestName, guestRole: f.guestRole })
  newEpisode(tpl.value, fields)
  ui.dlg.welcome = false
}

function explore () { newEpisode('blank', { name: 'Проба' }); ui.dlg.welcome = false }
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 720px; max-width: 96vw; }
.quick {
  display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 12px;
  border-radius: 10px; background: var(--acc); color: #140806; text-decoration: none;
  span { flex: 1; line-height: 1.3; } small { font-size: 13px; }
}
.tpls { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.tpl {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 14px;
  min-height: 150px;
  text-align: left;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #1a1816;
  color: var(--ink);
  cursor: pointer;
  b { font-size: 15px; }
  span { font-size: 13px; color: var(--mute); line-height: 1.4; }
  &:hover { border-color: #6a625a; }
  &.on { border-color: var(--acc); background: #2a1915; box-shadow: inset 0 0 0 1px var(--acc); }
}
</style>
