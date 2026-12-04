// e2e сървър: dist/spa на :4173 и фалшив Supabase (Auth + PostgREST + Storage) на :54399.
// GET /__state дава какво е стигнало до „облака“; POST /__reset изчиства; POST /__fail?n=1 проваля качвания.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../dist/spa/', import.meta.url))
const WEB = +(process.env.E2E_PORT || 4173), SB = 54399
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }

http.createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (p.endsWith('/')) p += 'index.html'
  try {
    const data = await readFile(join(ROOT, p))
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(data)
  } catch { res.writeHead(404).end('not found') }
}).listen(WEB, '127.0.0.1')

/* ---------- фалшив Supabase ---------- */
export const UID = '11111111-2222-3333-4444-555555555555'
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'mc@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' }
let db = new Map(), store = new Map(), uploads = [], log = [], failUploads = 0
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = () => { const now = Math.floor(Date.now() / 1000); return b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, email: USER.email, role: 'authenticated', aud: 'authenticated', exp: now + 3600, iat: now, session_id: 's1' }) + '.sig' }

function multipartFile (body, ct) {
  const bnd = Buffer.from('--' + ct.split('boundary=')[1])
  let i = body.indexOf(bnd)
  while (i !== -1) {
    const next = body.indexOf(bnd, i + bnd.length)
    const part = body.subarray(i + bnd.length, next === -1 ? body.length : next)
    const sep = part.indexOf('\r\n\r\n')
    const head = part.subarray(0, sep).toString()
    if (/name=""|filename=/.test(head)) {
      const m = head.match(/Content-Type: ([^\r\n]+)/i)
      return [part.subarray(sep + 4, part.length - 2), m ? m[1] : 'application/octet-stream']
    }
    i = next
  }
  return [Buffer.alloc(0), ct]
}

function handle (m, url, headers, body) {
  const u = new URL(url, 'http://x'), path = u.pathname, q = u.searchParams
  const J = { 'content-type': 'application/json' }, json = (st, o) => [st, J, Buffer.from(JSON.stringify(o))]
  log.push(`${m} ${path}`)
  if (path === '/__state') return json(200, { rows: [...db.values()], files: [...store.keys()], uploads, log })
  if (path === '/__reset') { db = new Map(); store = new Map(); uploads = []; log = []; failUploads = 0; return json(200, {}) }
  if (path === '/__fail') { failUploads = +q.get('n') || 1; return json(200, {}) }
  if (path === '/auth/v1/otp') return json(200, {})
  if (path === '/auth/v1/verify') {
    if (JSON.parse(body || '{}').token !== '123456') return json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
    return json(200, { access_token: jwt(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user: USER })
  }
  if (path === '/auth/v1/user') return json(200, USER)
  if (path === '/auth/v1/logout') return [204, {}, Buffer.alloc(0)]
  if (path === '/rest/v1/episodes') {
    let rows = [...db.values()]
    if (q.get('id')) rows = rows.filter(r => r.id === q.get('id').replace(/^eq\./, ''))
    if (m === 'GET') {
      const sel = q.get('select') || '*'
      const out = rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(r => {
        if (sel === '*') return r
        const o = {}
        for (const part of sel.split(',').map(s => s.trim())) {
          if (part.startsWith('scene:')) o.scene = r.settings?.scene
          else o[part] = r[part]
        }
        return o
      })
      if ((headers.accept || '').includes('vnd.pgrst.object')) {
        return out.length === 1 ? json(200, out[0]) : json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
      }
      return json(200, out)
    }
    if (m === 'POST') {
      for (const r of [].concat(JSON.parse(body))) {
        if (r.user_id !== UID) return json(403, { message: 'RLS' })
        db.set(r.id, r)
      }
      return [201, J, Buffer.alloc(0)]
    }
    if (m === 'DELETE') { rows.forEach(r => db.delete(r.id)); return [204, {}, Buffer.alloc(0)] }
  }
  const mo = path.match(/^\/storage\/v1\/object\/(?:authenticated\/)?audio\/(.+)$/)
  if (mo) {
    const p = decodeURIComponent(mo[1])
    if (m === 'POST' || m === 'PUT') {
      if (failUploads > 0) { failUploads--; return json(500, { statusCode: '500', error: 'Internal', message: 'upload failed (test)' }) }
      if (!p.startsWith(UID + '/')) return json(403, { message: 'RLS' })
      const ct = headers['content-type'] || ''
      const [data, type] = ct.startsWith('multipart/form-data') ? multipartFile(body, ct) : [body, ct]
      uploads.push({ path: p.split('/').slice(1).join('/'), type, bytes: data.length, magic: data.subarray(0, 4).toString('latin1') })
      store.set(p, [data, type])
      return json(200, { Key: 'audio/' + p, Id: 'x' })
    }
    if (m === 'GET') {
      if (!store.has(p)) return json(404, { message: 'not found' })
      const [data, type] = store.get(p)
      return [200, { 'content-type': type || 'application/octet-stream' }, data]
    }
  }
  if (path === '/storage/v1/object/audio' && m === 'DELETE') {
    for (const p of JSON.parse(body).prefixes) store.delete(p)
    return json(200, [])
  }
  log.push(`  UNHANDLED ${m} ${url}`)
  return json(404, {})
}

http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()
  const chunks = []
  req.on('data', c => chunks.push(c))
  req.on('end', () => {
    const [st, hd, out] = handle(req.method, req.url, req.headers, Buffer.concat(chunks))
    res.writeHead(st, { ...cors, ...hd, 'content-length': out.length }).end(out)
  })
}).listen(SB, '127.0.0.1')

console.log(`e2e: http://127.0.0.1:${WEB}/  supabase: http://127.0.0.1:${SB}`)
