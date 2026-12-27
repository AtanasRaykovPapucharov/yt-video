<template>
  <q-layout view="hHh LpR fFf">
    <q-header class="ug-head">
      <q-toolbar class="q-py-sm">
        <HubBack />
        <div class="logo" aria-hidden="true">Ъ</div>
        <q-toolbar-title class="display ttl">
          Ъндърграунд кукловод
          <span class="sub gt-sm">музика, разказ и интервю с кукли</span>
        </q-toolbar-title>
        <q-btn class="lt-md" flat no-caps icon="tune" label="Настройки" @click="ui.drawer = !ui.drawer" />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="ui.drawer" side="right" :width="360" :breakpoint="1023" show-if-above bordered class="ug-drawer">
      <q-scroll-area class="fit">
        <HostSettings />
      </q-scroll-area>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup>
import HubBack from '../components/HubBack.vue'
import { onBeforeUnmount } from 'vue'
import HostSettings from '@/components/HostSettings.vue'
import { ui } from '@/host/settings.js'
import { installKeys } from '@/host/keys.js'

const removeKeys = installKeys()
onBeforeUnmount(removeKeys)
</script>

<style scoped lang="scss">
.ug-head {
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
.logo {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  background: var(--acc);
  color: #140806;
  font: 900 22px Unbounded, sans-serif;
  transform: rotate(-4deg);
  margin-right: 8px;
}
.ttl { font-size: 20px; line-height: 1.1; }
.sub { font: 400 14px Rubik, sans-serif; color: var(--mute); margin-left: 10px; }
.ug-drawer { background: var(--panel); }
</style>
