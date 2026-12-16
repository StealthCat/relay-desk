import {openInventory, InventoryError} from './inventory.mjs'
import {fileURLToPath} from 'node:url'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {isIP} from 'node:net'
import {pages, allowed, meshtasticPages, meshtasticAllowed, unwrap} from './catalog.mjs'
import {openSession} from './meshtastic.mjs'

const root = new URL('./', import.meta.url)
const config = JSON.parse(await readFile(process.env.OPENHOP_CONFIG || new URL('config/repeaters.json',root),'utf8'))
if (!Array.isArray(config)) throw Error('repeaters.json must contain an array')
const inventory = await openInventory(config, process.env.OPENHOP_DATA || fileURLToPath(new URL('data/',root)))
// Browsers always send the name they used, so refusing unknown names blocks DNS rebinding.
const hostnames=new Set((process.env.RELAY_DESK_HOSTNAMES||'').split(',').map(h=>h.trim().toLowerCase()).filter(Boolean))
function trustedHost(host) {
  if(host===undefined) return true
  let name
  try {name=new URL('http://'+host).hostname} catch {return false}
  return name==='localhost' || isIP(name.replace(/^\[(.*)\]$/,'$1'))!==0 || hostnames.has(name)
}
function fleet() {
  return {nodes:inventory.nodes().map(({id,name,kind})=>({id,name,kind:kind==='meshtastic'?kind:'openhop'})),pages,kinds:{openhop:pages,meshtastic:meshtasticPages}}
}
async function mutation(req,url) {
  const headers=req.headers || {}
  const origin=headers.origin
  if(headers['x-relay-desk']!=='fleet' || headers['sec-fetch-site']==='cross-site' ||
    (origin && !['https://'+headers.host,'http://'+headers.host].includes(origin)))
    throw new InventoryError(403,'Use the fleet controls on this dashboard.')
  if(req.method==='POST') {
    if(headers['content-type']?.split(';')[0]!=='application/json') throw new InventoryError(415,'JSON required.')
    const chunks=[]
    let size=0
    for await(const chunk of req) {
      size+=chunk.length
      if(size>16384) throw new InventoryError(413,'Request too large.')
      chunks.push(chunk)
    }
    let input
    try {input=JSON.parse(Buffer.concat(chunks).toString())} catch {throw new InventoryError(400,'Invalid JSON.')}
    const selected=await inventory.add(input)
    return {...fleet(),selected}
  }
  const id=url.pathname.split('/').pop()
  await inventory.remove(id)
  sessions.get(id)?.close()
  sessions.delete(id)
  histories.delete(id)
  for(const key of cache.keys()) if(key.startsWith(id+'|')) cache.delete(key)
  return fleet()
}
const cache = new Map(), pending = new Map(), histories = new Map(), sessions = new Map()
const limit = 2*1024*1024
function redact(key,value) {
  return /password|passphrase|secret|(?:private|identity|api|transport|channel)[_-]?keys?$|token$|^psk$|^authorization$/i.test(key) ? '[redacted]' : value
}
async function fetchReading(node,path) {
  const cancel = new AbortController()
  const timer = setTimeout(()=>cancel.abort(),5500)
  try {
    const upstreamPath=path==='airtime_data'?'airtime_data?limit=512':path
    const response = await fetch(node.base+'/api/'+upstreamPath,{headers:node.key ? {'X-API-Key':node.key} : {}, redirect:'manual',signal:cancel.signal})
    if (!response.ok) return {ok:false,error:'HTTP '+response.status}
    const chunks=[]
    let size=0
    for await (const chunk of response.body) {
      size+=chunk.length
      if(size>limit) return {ok:false,error:'Response exceeds 2 MiB'}
      chunks.push(chunk)
    }
    const value=JSON.parse(Buffer.concat(chunks).toString(),redact)
    if (value?.success===false || value?.error) return {ok:false,error:'Repeater reported an API error'}
    return {ok:true,value}
  } catch(e) {
    return {ok:false,error:cancel.signal.aborted?'Request timed out':e instanceof SyntaxError?'Invalid JSON response':'Connection failed'}
  } finally {clearTimeout(timer);cancel.abort()}
}
function remember(id,sample) {
  const history=histories.get(id) || []
  history.push(sample)
  histories.set(id,history.slice(-120))
}
async function meshReading(node,path) {
  let session=sessions.get(node.id)
  if(!session) sessions.set(node.id,session=openSession(node.base,{onStats:sample=>remember(node.id,sample)}))
  return {...await session.read(path),time:Date.now()}
}
function reading(node,path) {
  if(node.kind==='meshtastic') return meshReading(node,path)
  const key=node.id+'|'+path, prior=cache.get(key)
  if(prior && Date.now()-prior.time<15000) return Promise.resolve(prior)
  if(pending.has(key)) return pending.get(key)
  const task=fetchReading(node,path).then(result=>{
    result.time=Date.now()
    if(!inventory.nodes().some(n=>n.id===node.id)) return result
    cache.set(key,result)
    if(path==='stats' && result.ok) {
      const s=unwrap(result.value)
      const splitTx=Number.isSafeInteger(s?.sent_flood_count) && Number.isSafeInteger(s?.sent_direct_count)
        ? s.sent_flood_count+s.sent_direct_count : undefined
      remember(node.id,{time:result.time,rx:s?.packets_received??s?.rx_count,tx:s?.packets_sent??splitTx})
    }
    return result
  }).finally(()=>pending.delete(key))
  pending.set(key,task)
  return task
}
const staticFiles={'/':['index.html','text/html'],'/clock.js':['clock.js','text/javascript'],'/visuals.js':['visuals.js','text/javascript'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
export async function handleRequest(req,res){
  const send=(status,content,mime='application/json')=>{
    res.writeHead(status,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; frame-src https://www.openstreetmap.org"})
    res.end(mime==='application/json'?JSON.stringify(content):content)
  }
  try {
    if(!trustedHost(req.headers?.host)) return send(403,{error:'Unrecognized host name. Add it to RELAY_DESK_HOSTNAMES or open the dashboard by IP address.'})
    const url=new URL(req.url,'http://localhost')
    if((req.method==='POST' && url.pathname==='/api/repeaters') ||
      (req.method==='DELETE' && /^\/api\/repeaters\/[a-zA-Z0-9-]+$/.test(url.pathname))) {
      return send(req.method==='POST'?201:200,await mutation(req,url))
    }
    if(req.method!=='GET') return send(405,{error:'Method unavailable'})
    if(Object.hasOwn(staticFiles,url.pathname)){
      const [file,type]=staticFiles[url.pathname]
      return send(200,await readFile(new URL('public/'+file,root)),type)
    }
    if(url.pathname==='/health') return send(200,{ok:true})
    if(url.pathname==='/api/fleet') return send(200,fleet())
    if(url.pathname==='/api/reading'){
      const node=inventory.nodes().find(n=>n.id===url.searchParams.get('node')),path=url.searchParams.get('path')
      if(!node || !(node.kind==='meshtastic'?meshtasticAllowed:allowed).has(path)) return send(404,{error:'Unknown node or resource'})
      const result=await reading(node,path)
      return send(200,{...result,history:path==='stats'?histories.get(node.id):undefined})
    }
    send(404,{error:'Not found'})
  } catch(err) {if(err instanceof InventoryError)return send(err.status,{error:err.message});send(500,{error:'Dashboard request failed'})}
}
if(import.meta.main){
  // HOST takes one address or several separated by commas, such as 192.168.1.50,fd00::50.
  const hosts=[...new Set((process.env.HOST || '127.0.0.1').split(',').map(h=>h.trim().replace(/^\[(.*)\]$/,'$1')).filter(Boolean))]
  const servers=[]
  let port=Number(process.env.PORT || 8080)
  for(const host of hosts) {
    const server=http.createServer(handleRequest)
    await new Promise((resolve,reject)=>{
      server.once('error',err=>{
        // HOST=:: serves IPv6 and IPv4 together. A host without IPv6 falls back to IPv4 instead of failing to start.
        if(host!=='::' || !['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(err.code)) return reject(Error('Cannot listen on '+host+': '+err.message))
        server.once('error',reject)
        server.listen(port,'0.0.0.0')
      })
      server.once('listening',resolve)
      server.listen(port,host)
    })
    // With PORT=0 every address shares the port the first one was given.
    port=server.address().port
    servers.push(server)
    console.log('Listening on port '+port+' at '+server.address().address)
  }
  // Node ignores SIGTERM by default when it runs as PID 1 in a container.
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{
    let open=servers.length
    for(const server of servers) {server.close(()=>{if(!--open) process.exit(0)});server.closeAllConnections()}
  })
}
