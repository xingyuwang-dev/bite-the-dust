import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'

// 当前灰盒的八辆车均在开场可见，全部属于 opening；不存在的后续资产不提前下载。
export const assetManifest = {
  shell: [{ id: 'instant-shell', source: 'inline HTML/CSS' }],
  opening: [
    { id: 'gameplay', source: 'async module + procedural meshes' },
    { id: 'havok-wasm', source: havokWasmUrl },
  ],
  'dust-valley-later': [],
  'shared-later': [],
  levels: {},
} as const

export const loadOpening = () => import('../core/GameApp')
export const physicsWasmUrl = havokWasmUrl

export async function loadPhysicsBinary(signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(physicsWasmUrl, { signal })
  if (!response.ok) throw new Error(`Physics download failed (${response.status})`)
  return response.arrayBuffer()
}
