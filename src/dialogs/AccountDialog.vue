<template>
  <q-dialog :position="$q.screen.lt.sm ? 'bottom' : 'standard'" v-model="ui.dlg.account" @hide="reset">
    <q-card class="dlg">
      <q-card-section class="row items-center no-wrap">
        <div class="col">
          <div class="display text-h6">{{ t('cloud.title') }}</div>
          <div class="muted small">{{ t('cloud.lead') }}</div>
        </div>
        <q-btn flat round dense icon="close" :aria-label="t('common.close')" v-close-popup />
      </q-card-section>

      <!-- влязъл -->
      <q-card-section v-if="ui.cloud.user" class="q-pt-none">
        <div class="row items-center q-gutter-sm">
          <q-icon name="account_circle" size="32px" color="primary" />
          <div class="col">
            <div class="text-weight-medium">{{ ui.cloud.user.email }}</div>
            <div class="muted small">{{ ui.cloud.syncing ? t('cloud.syncing') : ui.cloud.error ? t('cloud.errorShort') : t('cloud.synced') }}</div>
          </div>
        </div>
        <q-banner v-if="ui.cloud.error" dense rounded class="warn q-mt-md">
          <template #avatar><q-icon name="warning" color="warning" /></template>
          {{ t('cloud.errorText') }}<br><small class="muted">{{ ui.cloud.error }}</small>
        </q-banner>
      </q-card-section>

      <!-- вход -->
      <q-card-section v-else class="q-pt-none">
        <q-form v-if="step === 'email'" class="q-gutter-y-sm" @submit.prevent="send">
          <q-input
            v-model="email" type="email" filled dense dark autofocus :label="t('cloud.email')" autocomplete="email"
            :rules="[v => /.+@.+\..+/.test(v) || t('cloud.badEmail')]" lazy-rules
          />
          <q-btn type="submit" unelevated no-caps color="primary" text-color="dark" icon="mail" :label="t('cloud.sendLink')" :loading="busy" class="full-width" />
        </q-form>

        <div v-else class="q-gutter-y-sm">
          <q-banner dense rounded class="ok">
            <template #avatar><q-icon name="mark_email_read" color="positive" /></template>
            {{ t('cloud.sent', { email }) }}
          </q-banner>
          <q-form class="row q-col-gutter-sm items-start" @submit.prevent="verify">
            <div class="col">
              <q-input v-model="code" filled dense dark inputmode="numeric" maxlength="10" :label="t('cloud.code')" :hint="t('cloud.codeHint')" />
            </div>
            <div class="col-auto">
              <q-btn type="submit" unelevated no-caps color="secondary" text-color="dark" :label="t('cloud.verify')" :loading="busy" :disable="code.trim().length < 6" />
            </div>
          </q-form>
          <q-btn flat dense no-caps color="grey-5" icon="arrow_back" :label="t('cloud.otherEmail')" @click="step = 'email'" />
        </div>
        <p v-if="err" class="text-negative small q-mt-sm" role="alert">{{ err }}</p>
      </q-card-section>

      <q-card-actions v-if="ui.cloud.user" class="q-px-md q-pb-md">
        <q-btn flat no-caps icon="sync" :label="t('cloud.syncNow')" color="secondary" :loading="ui.cloud.syncing" @click="syncAll" />
        <q-space />
        <q-btn flat no-caps icon="logout" :label="t('cloud.signOut')" color="grey-5" @click="signOut" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ui } from '@/host/settings.js'
import { sendLink, verifyCode, signOut } from '@/host/cloud.js'
import { syncAll } from '@/host/episodes.js'

const { t } = useI18n()
const step = ref('email')
const email = ref('')
const code = ref('')
const busy = ref(false)
const err = ref('')

function reset () { if (!ui.cloud.user) { code.value = ''; err.value = '' } }

async function send () {
  err.value = ''
  busy.value = true
  try { await sendLink(email.value.trim()); step.value = 'code' } catch (e) { err.value = e?.message || t('cloud.sendFail') } finally { busy.value = false }
}
async function verify () {
  err.value = ''
  busy.value = true
  try { await verifyCode(email.value.trim(), code.value.trim()); step.value = 'email'; code.value = '' } catch (e) { err.value = e?.message || t('cloud.codeFail') } finally { busy.value = false }
}
</script>

<style scoped lang="scss">
.dlg { background: var(--panel); width: 440px; max-width: 96vw; }
.small { font-size: 13px; }
.warn { background: #2e2410; color: var(--ink); }
.ok { background: #13281b; color: var(--ink); }
</style>
