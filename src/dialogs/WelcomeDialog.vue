<template>
  <q-dialog v-model="ui.dlg.welcome" :persistent="!ui.episode.id" :maximized="$q.screen.lt.sm">
    <q-card class="dlg">
      <q-card-section class="row items-start no-wrap">
        <div class="col">
          <div class="display text-h5">{{ ui.episode.id ? t('welcome.newTitle') : t('welcome.title') }}</div>
          <div class="muted q-mt-xs">{{ t('welcome.lead') }}</div>
        </div>
        <q-btn-toggle
          v-if="!ui.episode.id" :model-value="locale" :options="langs" dense no-caps unelevated class="lang q-mr-sm"
          color="transparent" text-color="grey-5" toggle-color="grey-9" toggle-text-color="white" @update:model-value="setLocale"
        />
        <q-btn v-if="ui.episode.id" flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>

      <q-card-section class="q-pt-none">
        <router-link v-if="$q.screen.lt.md" to="/quick" class="quick" @click="P.welcomed = true; ui.dlg.welcome = false">
          <q-icon name="bolt" size="26px" />
          <span><b>{{ t('welcome.quick') }}</b><br><small>{{ t('welcome.quickText') }}</small></span>
          <q-icon name="arrow_forward" />
        </router-link>
        <div class="tpls" role="radiogroup" :aria-label="t('welcome.kind')">
          <button
            v-for="x in TEMPLATES" :key="x.id" type="button" class="tpl" :class="{ on: tpl === x.id }"
            role="radio" :aria-checked="tpl === x.id ? 'true' : 'false'" @click="tpl = x.id"
          >
            <q-icon :name="x.icon" size="26px" />
            <b class="display">{{ t(`tpl.${x.id}.title`) }}</b>
            <span>{{ t(`tpl.${x.id}.text`) }}</span>
          </button>
        </div>

        <!-- как ще записваш: от записи (монтаж) или на живо с микрофон -->
        <div class="lbl">{{ t('welcome.how') }}</div>
        <div class="tpls modes" role="radiogroup" :aria-label="t('welcome.how')">
          <button
            v-for="m in modes" :key="m.id" type="button" class="tpl mode" :class="{ on: mode === m.id }"
            role="radio" :aria-checked="mode === m.id ? 'true' : 'false'" @click="mode = m.id"
          >
            <q-icon :name="m.icon" size="24px" />
            <span class="mode-txt"><b class="display">{{ t('mode.' + m.id) }}</b><span>{{ t('welcome.mode.' + m.id) }}</span></span>
          </button>
        </div>

        <div class="row q-col-gutter-sm q-mt-md">
          <div class="col-12">
            <q-input v-model="f.name" filled dense dark :label="t('layout.episodeName')" :placeholder="t(`tpl.${tpl}.title`)" maxlength="60" />
          </div>
          <template v-if="tpl !== 'blank'">
            <div class="col-12 col-sm-6"><q-input v-model="f.band" filled dense dark :label="t('welcome.band')" maxlength="40" /></div>
            <div class="col-12 col-sm-6"><q-input v-model="f.info" filled dense dark :label="t('settings.info')" maxlength="48" /></div>
          </template>
          <template v-if="tpl === 'intv'">
            <div class="col-12 col-sm-6"><q-input v-model="f.guestName" filled dense dark :label="t('settings.guestName')" maxlength="40" /></div>
            <div class="col-12 col-sm-6"><q-input v-model="f.guestRole" filled dense dark :label="t('welcome.guestRole')" maxlength="48" /></div>
          </template>
        </div>
        <p v-if="tpl === 'review'" class="note">{{ t('welcome.reviewNote') }}</p>
      </q-card-section>

      <q-card-actions class="q-px-md q-pb-md">
        <q-space />
        <q-btn v-if="!ui.episode.id" flat no-caps :label="t('welcome.explore')" color="grey-5" @click="explore" />
        <q-btn unelevated no-caps color="primary" text-color="dark" icon-right="arrow_forward" :label="t('welcome.start')" @click="create" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref, reactive, watch } from 'vue'
import { useQuasar } from 'quasar'
import { S, P, ui } from '@/host/settings.js'
import { TEMPLATES, newEpisode } from '@/host/episodes.js'
import { setMode } from '@/host/live.js'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale } from '@/i18n/index.js'

const $q = useQuasar()
const { t, locale } = useI18n()
const langs = LOCALES.map(l => ({ label: l.label, value: l.value }))
const tpl = ref('narr')
const mode = ref(ui.mode)
const modes = [{ id: 'build', icon: 'view_timeline' }, { id: 'live', icon: 'sensors' }]
const f = reactive({ name: '', band: '', info: '', guestName: '', guestRole: '' })

// при отваряне: предложи текущите имена
watch(() => ui.dlg.welcome, open => {
  if (!open) return
  Object.assign(f, { name: '', band: S.band, info: S.info, guestName: S.guestName, guestRole: S.guestRole })
  mode.value = ui.mode
})

function create () {
  const fields = { name: f.name }
  if (tpl.value !== 'blank') Object.assign(fields, { band: f.band, info: f.info })
  if (tpl.value === 'intv') Object.assign(fields, { guestName: f.guestName, guestRole: f.guestRole })
  newEpisode(tpl.value, fields)
  setMode(mode.value)
  ui.dlg.welcome = false
}

function explore () { newEpisode('blank', { name: t('welcome.trial') }); ui.dlg.welcome = false }
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 720px; max-width: 96vw; }
.lang { border: 1px solid var(--line); border-radius: 6px; :deep(.q-btn) { min-width: 38px; font-weight: 600; } }
.quick {
  display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 12px;
  border-radius: 10px; background: var(--acc); color: #140806; text-decoration: none;
  span { flex: 1; line-height: 1.3; } small { font-size: 13px; }
}
.tpls { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.lbl { font-size: 13px; color: var(--mute); margin: 16px 0 8px; }
.modes { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.tpl.mode {
  flex-direction: row; align-items: center; gap: 12px; min-height: 0; padding: 12px 14px;
  .mode-txt { display: flex; flex-direction: column; gap: 2px; }
}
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
