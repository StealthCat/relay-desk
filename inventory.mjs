import {mkdir, readFile, rename, writeFile, rm} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {isIPv6} from 'node:net'

export class InventoryError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

function address(value) {
  let url
  try { url = new URL(value) } catch {}
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.search || url.hash || url.username || url.password)
    throw new InventoryError(400, 'Enter an HTTP or HTTPS base URL without credentials, a query, or a fragment. Put an IPv6 address in square brackets, such as http://[fd00::50]:8000.')
  return url.href.replace(/\/+$/, '')
}

// meshtasticd is reached by host and port. A bare host uses the default API port.
function endpoint(value) {
  let text = typeof value === 'string' ? value.trim().replace(/^(?:tcp|meshtastic):\/\//i, '').replace(/\/$/, '') : ''
  // An IPv6 address without brackets is taken whole, because its last group cannot be told from a port.
  if (isIPv6(text) && !text.includes('%')) text = '[' + text + ']'
  const match = /^(\[[0-9a-f:.]+\]|[a-z0-9._-]+)(?::(\d{1,5}))?$/i.exec(text)
  const port = match?.[2] === undefined ? 4403 : Number(match[2])
  let host
  try { host = new URL('http://' + match[1]).hostname } catch {}
  if (!host || port < 1 || port > 65535)
    throw new InventoryError(400, 'Enter the meshtasticd host, optionally followed by a port, such as 192.168.1.60:4403 or [fd00::60]:4403.')
  return 'tcp://' + host + ':' + port
}
const isMeshtastic = item => /^meshtasticd?$/i.test(item?.type ?? '') || /^(?:tcp|meshtastic):\/\//i.test(item?.url ?? '')

export async function openInventory(seeds, directory) {
  const file = join(directory, 'fleet.json')
  const configured = seeds.map((item, i) => {
    const entry = 'repeater '+(i+1)+' in the repeater configuration'
    if (item === null || typeof item !== 'object') throw Error('Expected an object for '+entry)
    let base
    try { base = isMeshtastic(item) ? endpoint(item.url) : address(item.url) } catch (err) { throw Error('Invalid url for '+entry+'. '+err.message) }
    if (isMeshtastic(item)) return {id:String(i+1), name:item.name || new URL(base).hostname, base, kind:'meshtastic'}
    if (item.apiKeyEnv && !process.env[item.apiKeyEnv]) throw Error('Missing API key environment variable for '+entry)
    return {id:String(i+1), name:item.name || new URL(base).hostname, base,
      key:item.apiKeyEnv ? process.env[item.apiKeyEnv] : item.apiKey}
  })
  let state = {added:[], hidden:[]}
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'))
    // Keep usable entries from an older or hand-edited file instead of failing every request.
    state = {
      added: (Array.isArray(saved?.added) ? saved.added : [])
        .filter(n => typeof n?.id === 'string' && typeof n.base === 'string')
        .map(n => ({...n, name: typeof n.name === 'string' && n.name ? n.name : n.base})),
      hidden: (Array.isArray(saved?.hidden) ? saved.hidden : []).filter(h => typeof h === 'string')
    }
  } catch (err) { if (err.code !== 'ENOENT') throw err }
  function nodes() {
    return [...configured.filter(n => !state.hidden.includes(n.base)), ...state.added]
  }
  let tail = Promise.resolve()
  function update(change) {
    const task = tail.then(async () => {
      const next = structuredClone(state)
      const id = change(next)
      await mkdir(directory, {recursive:true, mode:0o700})
      const tmp = file+'.'+randomUUID()
      try {
        await writeFile(tmp, JSON.stringify(next), {mode:0o600, flag:'wx'})
        await rename(tmp, file)
      } finally { await rm(tmp, {force:true}) }
      state = next
      return id
    })
    tail = task.catch(() => {})
    return task
  }
  return {
    nodes,
    add(input) {
      return update(next => {
        const name = typeof input?.name==='string' ? input.name.trim() : ''
        if (!name || name.length>100) throw new InventoryError(400,'Enter a name of 1 to 100 characters.')
        const mesh = isMeshtastic(input)
        const base = mesh ? endpoint(input.url) : address(input.url)
        const key = input.apiKey ?? ''
        if (mesh && key) throw new InventoryError(400,'meshtasticd has no API token. Leave the token empty.')
        if (typeof key!=='string' || key.length>4096 || /[^\x20-\x7e]/.test(key)) throw new InventoryError(400,'Enter a valid API token.')
        if (nodes().some(n=>n.base===base)) throw new InventoryError(409,'This repeater address is already in the fleet.')
        const id = randomUUID()
        next.added.push(mesh ? {id,name,base,kind:'meshtastic'} : {id,name,base,key})
        return id
      })
    },
    remove(id) {
      return update(next=>{
        const node = nodes().find(n=>n.id===id)
        if (!node) throw new InventoryError(404,'Repeater not found.')
        if (configured.some(n=>n.id===id)) next.hidden.push(node.base)
        else next.added = next.added.filter(n=>n.id!==id)
        return id
      })
    }
  }
}
