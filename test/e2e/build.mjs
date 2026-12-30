// Сборка за e2e: облакът сочи към фалшивия Supabase от server.mjs.
import { execSync } from 'node:child_process'
execSync('npx quasar build', {
  stdio: 'inherit',
  env: { ...process.env, UG_SUPABASE_URL: 'http://127.0.0.1:54399', UG_SUPABASE_KEY: 'sb_publishable_e2e', UG_INLINE: '', UG_HUB: '0' }
})
