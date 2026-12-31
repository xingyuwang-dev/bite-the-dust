import { afterEach, expect, it, vi } from 'vitest'
import { loadPhysicsBinary, physicsWasmUrl } from '../src/assets/AssetManifest'
afterEach(() => vi.unstubAllGlobals())
it('checks HTTP status and retries an unsuccessful download without a poisoned cache', async () => {
  const bytes = new ArrayBuffer(8)
  const fetcher = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => bytes })
  vi.stubGlobal('fetch', fetcher)
  const signal = new AbortController().signal
  await expect(loadPhysicsBinary(signal)).rejects.toThrow('503')
  expect(await loadPhysicsBinary(signal)).toBe(bytes)
  expect(fetcher).toHaveBeenLastCalledWith(physicsWasmUrl, { signal })
})
it('passes the attempt cancellation through to the download', async () => {
  const abort = new AbortController(); abort.abort()
  vi.stubGlobal('fetch', vi.fn((_url, { signal }) => Promise.reject(signal.reason)))
  await expect(loadPhysicsBinary(abort.signal)).rejects.toThrow()
})
