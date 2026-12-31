// 本地可重复加载实验；不作为生产托管服务器。每个前缀保留相对资产路径。
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
const root = resolve(process.argv[2] ?? 'dist')
const port = Number(process.argv[3] ?? 4173)
const failed = new Set()
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' }
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const [, profile, ...parts] = url.pathname.split('/')
  if (!['cold', 'warm', 'slow', 'fail-once', 'shell-only'].includes(profile)) { res.writeHead(404); res.end('Use /cold/, /warm/, /slow/, /fail-once/ or /shell-only/'); return }
  let pathname
  try { pathname = decodeURIComponent(parts.join('/') || 'index.html') }
  catch { res.writeHead(400); res.end(); return }
  const path = resolve(root, pathname)
  if (!path.startsWith(root + sep)) { res.writeHead(403); res.end(); return }
  if (profile === 'fail-once' && path.endsWith('.wasm') && !failed.has(profile)) {
    failed.add(profile); res.writeHead(503, { 'Cache-Control': 'no-store' }); res.end('Intentional first WASM failure'); return
  }
  try {
    let data = await readFile(path)
    if (path.endsWith('.html')) {
      let html = data.toString().replace('<head>', `<head><meta name="boot-profile" content="${profile}">`)
      if (profile === 'shell-only') html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<link[^>]*rel="modulepreload"[^>]*>/g, '')
      data = Buffer.from(html)
    }
    const gzip = /gzip/.test(req.headers['accept-encoding'] ?? '')
    if (gzip) data = gzipSync(data)
    res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': profile === 'warm' && !path.endsWith('.html') ? 'public, max-age=86400' : 'no-store',
      'Vary': 'Accept-Encoding', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}) })
    if (profile !== 'slow') { res.end(data); return }
    // 每响应约 1.6 Mbps + 150 ms 延迟；并发响应不共享带宽，并非真实手机网络模拟。
    const chunk = 10_000
    let offset = 0, timer
    const send = () => {
      if (res.destroyed) return
      res.write(data.subarray(offset, offset + chunk)); offset += chunk
      if (offset >= data.length) res.end()
      else timer = setTimeout(send, 50)
    }
    timer = setTimeout(send, 150)
    res.on('close', () => clearTimeout(timer))
  } catch { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end('Missing asset') }
}).listen(port, '127.0.0.1', () => console.log(`Boot profiles: http://127.0.0.1:${port}/cold/`))
