'use strict'
const $=id=>document.getElementById(id)
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);if(cls)n.className=cls;return n}
const human=k=>k.replaceAll('_',' ')
const format=v=>v==null?'—':typeof v==='number'?v.toLocaleString(undefined,{maximumFractionDigits:8}):typeof v==='boolean'?(v?'Yes':'No'):String(v)
const unpack=v=>v?.data??v
const time=stationClock.time
const uptime=s=>Number.isFinite(s)?Math.floor(s/86400)+'d '+Math.floor(s%86400/3600)+'h '+Math.floor(s%3600/60)+'m':'—'
let fleet,page='Overview',node,epoch=0,busy=false,lastRefresh=0
const isMesh=n=>n?.kind==='meshtastic'
const pagesOf=n=>fleet.kinds?.[n?.kind]||fleet.pages
// meshtasticd readings come from its TCP stream, so they have no /api/ route to name.
const sourceName=path=>isMesh(node)?'meshtasticd · '+path:'/api/'+path
function row(k,v,key=k){const r=el('div',null,'row');r.append(el('span',k),stationClock.readout(key,v)??el('span',format(v)));return r}
function panel(title){const n=el('section',null,'panel');n.append(el('h2',title));return n}
function tree(value,key=''){
  const n=el('div')
  if(value===null || typeof value!=='object'){n.append(el('p',format(value)));return n}
  const entries=Object.entries(value)
  if(!entries.length)n.append(el('p',Array.isArray(value)?'No entries':'No fields','muted'))
  for(const [k,v] of entries){
    if(v!==null && typeof v==='object'){
      const d=el('details',null,'nested');d.append(el('summary',human(k)+' · '+Object.keys(v).length))
      d.addEventListener('toggle',()=>{if(d.open && d.children.length===1)d.append(tree(v,k))})
      n.append(d)
    }else n.append(row(human(k),v,Array.isArray(value)?key:k))
  }
  return n
}
function resource(title,r,open=false){
  const d=el('details',null,'resource'),s=el('summary',title)
  s.append(el('small',r.ok?'Available':r.error,r.ok?'':'error'));d.append(s)
  if(r.ok)d.addEventListener('toggle',()=>{if(d.open && d.children.length===1)d.append(tree(r.value))});else d.append(el('p',r.error==='HTTP 404'?'This route is unavailable on this repeater.':r.error,'error'))
  d.open=open;return d
}
function activity(samples){
  const p=panel('Packet activity'),points=[]
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],mins=(b.time-a.time)/60000
    if([a.rx,b.rx,a.tx,b.tx].every(Number.isFinite) && mins>0 && mins<2 && b.rx>=a.rx && b.tx>=a.tx)points.push({rx:(b.rx-a.rx)/mins,tx:(b.tx-a.tx)/mins,time:b.time})
  }
  if(!points.length){p.append(el('p','Waiting for two consecutive RX and TX counter readings.','muted'));return p}
  const latest=points.at(-1)
  p.append(row('Received / min',latest.rx.toFixed(1)),row('Sent / min',latest.tx.toFixed(1)))
  if(points.length>1){
    const max=Math.max(1,...points.flatMap(v=>[v.rx,v.tx]))
    const scope=el('div',null,'traffic-scope')
    const duration=latest.time-points[0].time
    for(const key of ['rx','tx']){
      const lane=el('figure',null,'scope-lane '+key)
      lane.append(el('figcaption',key.toUpperCase()))
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
      svg.setAttribute('viewBox','0 0 320 40')
      svg.setAttribute('preserveAspectRatio','none')
      svg.setAttribute('role','img')
      svg.setAttribute('aria-label',key.toUpperCase()+' packets per minute, latest '+latest[key].toFixed(1))
      const line=document.createElementNS(svg.namespaceURI,'polyline')
      line.setAttribute('points',points.map(v=>{
        const x=2+316*(v.time-points[0].time)/duration
        return x+','+(36-32*v[key]/max)
      }).join(' '))
      svg.append(line);lane.append(svg);scope.append(lane)
    }
    scope.append(el('small','Shared scale 0–'+max.toLocaleString(undefined,{maximumFractionDigits:1})+' packets/min · '+time(points[0].time)+' – '+time(latest.time)))
    p.append(scope)
  }
  return p
}
// A seven-segment display for actual whole-number packet counters.
const segmentPaths = [
  'M3 1h10l-2 2H5z','M14 2v8l-2-1V4z','M14 12v8l-2-2v-5z',
  'M3 21l2-2h6l2 2z','M2 12l2 1v5l-2 2z','M2 2l2 2v5l-2 1z','M3 11l2-1h6l2 1-2 1H5z'
]
const digitSegments = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
function counterDisplay(value){
  const readout=el('strong',format(value))
  if(!Number.isSafeInteger(value) || value<0 || value>99999999)return readout
  const digits=String(value)
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 '+digits.length*17+' 23')
  svg.setAttribute('aria-hidden','true')
  svg.classList.add('counter-digits')
  Array.from(digits).forEach((digit,index)=>{
    segmentPaths.forEach((shape,segment)=>{
      const path=document.createElementNS(svg.namespaceURI,'path')
      path.setAttribute('d',shape)
      path.setAttribute('transform','translate('+index*17+' 0)')
      if(!digitSegments[Number(digit)].includes('abcdefg'[segment]))path.setAttribute('opacity','.09')
      svg.append(path)
    })
  })
  readout.replaceChildren(el('span',format(value),'visually-hidden'),svg)
  return readout
}
function overview(r){
  const s=unpack(r.value)||{}, m=el('div',null,'metrics')
  for(const [label,display] of [
    ['Uptime',el('strong',uptime(s.uptime_secs??s.uptime_seconds))],
    ['Packets received',counterDisplay(r.history?.at(-1)?.rx??s.packets_received??s.rx_count)],
    ['Packets sent',counterDisplay(r.history?.at(-1)?.tx??s.packets_sent)],
    ['Radio',el('strong',s.radio_type??'—')]
  ]){
    const n=el('div',null,'metric')
    n.append(el('span',label.toUpperCase(),'eyebrow'),display)
    m.append(n)
  }
  const grid=el('div',null,'two'),identity=panel(isMesh(node)?'Node identity':'Repeater identity')
  if(isMesh(node))identity.append(row('Node',s.site_name?.trim() || node.name),row('Node ID',s.node_id),row('Firmware',s.version),row('Hardware',s.hardware),row('Role',s.role))
  else identity.append(row('Site',s.site_name?.trim() || s.config?.node_name || node.name),row('Repeater version',s.version),row('Core version',s.core_version))
  grid.append(activity(r.history||[]),identity)
  const panels=[m,grid]
  const signals=Object.fromEntries(['radio_status','noise_floor_dbm','crc_error_count','forwarded_count','dropped_count','utilization_percent'].filter(k=>s[k]!=null).map(k=>[k,s[k]]))
  if(Object.keys(signals).length)panels.push(instrumentViews.render('stats',signals,node.id,r.time,'Radio & traffic'))
  if(Array.isArray(s.recent_packets) && s.recent_packets.length){
    const latest=s.recent_packets.map(p=>({packet:p,ms:stationClock.milliseconds(p?.timestamp)}))
      .filter(entry=>entry.ms!==null).sort((a,b)=>b.ms-a.ms).slice(0,8)
      .map(({packet:p})=>({
        time:p.timestamp,
        direction:p.transmitted===true?'TX':p.transmitted===false?'RX':null,
        rssi_dbm:p.rssi??null,snr_db:p.snr??null,bytes:p.length??null,
        drop_reason:p.drop_reason||null
      }))
    if(latest.length)panels.push(instrumentViews.render('stats',latest,node.id,r.time,'Latest packets'))
  }
  return panels
}
function updatePanelMenu(){
  const headings=[...document.querySelectorAll('#map-panel:not([hidden]) h2, #content h2')]
  const tools=$('panel-tools'),menu=$('panel-jump')
  tools.hidden=page==='Overview' || headings.length<3
  if(tools.hidden)return
  const names=headings.map(h=>h.textContent)
  headings.forEach((h,i)=>{h.id='instrument-'+i;h.tabIndex=-1})
  if([...menu.options].slice(1).map(o=>o.textContent).join('\n')!==names.join('\n')){
    menu.length=1
    names.forEach((name,i)=>menu.add(new Option(name,'instrument-'+i)))
  }
}
function render(paths,results){
  const c=$('content'),opened=new Set([...c.querySelectorAll('details[open]')].map(d=>d.firstChild.textContent))
  c.replaceChildren()
  const stats=results[paths.indexOf('stats')],s=unpack(stats?.value)||{}
  const failures=paths.map((path,i)=>({path,result:results[i]})).filter(entry=>!entry.result.ok)
  if(failures.length){
    const warning=panel('Unavailable sources')
    warning.classList.add('source-warning')
    for(const {path,result} of failures)warning.append(row(sourceName(path),result.error))
    c.append(warning)
  }
  if(page==='Overview' && stats?.ok)c.append(...overview(stats))
  {
    const subsets={'Combined diagnostics':['radio_status','rx_count','packets_received','packets_sent','forwarded_count','dropped_count','crc_error_count','noise_floor_dbm','utilization_percent','uptime_seconds','uptime_secs'],'Telemetry & sensors':['sensors'],'GPS & location':['gps'],'Radio & RF':['radio','radio_type','radios','radio_stack','fabric','sx1262','modem_tcp','modem_usb','ch341','kiss'],'Network & connectivity':['network','connectivity','fabric'],'System & hardware':['version','core_version','uptime_secs','radio_stack']}
    const keys=(subsets[page]||[]).filter(k=>Object.hasOwn(s,k))

    if(page==='GPS & location'){
      const gps=unpack(results[0].value)??s.gps,pos=gps?.position
      const usable=Number.isFinite(pos?.latitude) && Math.abs(pos.latitude)<=90 &&
        Number.isFinite(pos?.longitude) && Math.abs(pos.longitude)<=180
      showMap(usable ? pos : null,gps?.status,gps?.position_meta?.source)
      if(usable){
        const card=panel('Reported position');card.append(row('Latitude',pos.latitude),row('Longitude',pos.longitude),row('Fix valid',gps.status?.fix_valid),row('Stale',gps.status?.stale))
        const a=el('a','View coordinates on OpenStreetMap ↗');a.href='https://www.openstreetmap.org/?mlat='+pos.latitude+'&mlon='+pos.longitude;a.target='_blank';a.rel='noreferrer';card.append(a);c.append(card)
      }
    }
    paths.forEach((p,i)=>{
      const r=results[i]
      if(!r.ok || (page==='Overview' && p==='stats'))return
      if(p==='stats' && page==='GPS & location' && results[0].ok && unpack(results[0].value)?.position)return
      if(p==='stats' && Object.hasOwn(subsets,page)){
        if(keys.length)c.append(instrumentViews.render(p,Object.fromEntries(keys.map(k=>[k,s[k]])),node.id,r.time,'Reported '+page.replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase())))
        return
      }
      c.append(instrumentViews.render(p,unpack(r.value),node.id,r.time))
    })
    const raw=el('section',null,'raw-sources')
    raw.append(el('h2',isMesh(node)?'Decoded readings':'API responses'))
    paths.forEach((p,i)=>raw.append(resource(sourceName(p),results[i])))
    c.append(raw)
  }
  c.querySelectorAll('details').forEach(d=>{if(opened.has(d.firstChild.textContent))d.open=true})
}
function showMap(pos,status,source){
  const screen=$('map-screen')
  $('map-panel').hidden=false
  const stale=status?.stale===true, invalid=status?.fix_valid===false
  $('map-status').textContent=!pos?'No coordinates reported.':source==='manual_config'?'Configured station location · manual coordinates':stale?'Last reported position · stale GPS reading':invalid?'Reported position · no valid GPS fix':'Reported repeater position'
  if(!pos){screen.replaceChildren();return}
  const {latitude:lat,longitude:lon}=pos
  const span=.022/Math.max(.1,Math.cos(lat*Math.PI/180))
  const bbox=[Math.max(-180,lon-span),Math.max(-90,lat-.014),Math.min(180,lon+span),Math.min(90,lat+.014)]
  const src='https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({bbox:bbox.join(','),layer:'mapnik',marker:lat+','+lon})
  if(screen.firstChild?.src===src)return
  const frame=el('iframe')
  frame.title=node.name+' GPS location on OpenStreetMap'
  frame.referrerPolicy='no-referrer';frame.src=src
  screen.replaceChildren(frame)
}
async function refresh(reset=false){
  if(!node)return
  if(busy&&!reset)return
  const id=++epoch;busy=true;lastRefresh=Date.now()
  if(reset)$('content').replaceChildren()
  delete $('state').dataset.health
  $('state').textContent='Reading '+node.name+'…';$('refresh').disabled=true
  const paths=pagesOf(node)[page]
  try{
    const results=await Promise.all(paths.map(async p=>{
      const r=await fetch('api/reading?'+new URLSearchParams({node:node.id,path:p}));if(!r.ok)throw Error('Dashboard unavailable');return r.json()
    }))
    if(id!==epoch)return
    render(paths,results)
    updatePanelMenu()
    const ok=results.filter(r=>r.ok).length
    $('state').dataset.health=ok===paths.length?'ready':'partial'
    $('state').textContent=ok+' of '+paths.length+' sources available · Checked '+stationClock.full(Math.min(...results.map(r=>r.time)))+(results.some(r=>/HTTP 40[13]/.test(r.error))?' · Check this repeater’s API token and permissions.':'')
    if(page==='Overview' && fleet.nodes.length>1) await showFleet(id,results[0])
  }catch{if(id===epoch)$('state').textContent='Dashboard connection lost. Displayed readings may be stale.'}
  finally{if(id===epoch){busy=false;$('refresh').disabled=false}}
}
async function showFleet(id,selected){
  const card=panel('Fleet status')
  $('content').prepend(card)
  for(let i=0;i<fleet.nodes.length;i+=4){
    if(id!==epoch)return
    await Promise.all(fleet.nodes.slice(i,i+4).map(async n=>{
      const kind=isMesh(n)?'meshtasticd':'openHop Repeater'
      const line=el('div',null,'row fleet-row'),button=el('button',n.name),software=el('span',kind,'fleet-kind'),state=el('span','Checking…')
      button.onclick=()=>{$('node').value=n.id;select()}
      line.append(button,software,state);card.append(line)
      try{
        const r=n.id===node.id?selected:await (await fetch('api/reading?'+new URLSearchParams({node:n.id,path:'stats'}))).json()
        state.textContent=(r.ok?'Reachable':r.error)+' · '+time(r.time)
        const s=r.ok?unpack(r.value)||{}:{}
        const details=isMesh(n)?[s.version,s.role]:[s.version,s.core_version&&'core '+s.core_version,s.radio_type]
        software.textContent=[kind,...details.filter(v=>typeof v==='string'||typeof v==='number')].join(' · ')
      }catch{state.textContent='Dashboard unavailable'}
    }))
  }
}
function select(){
  $('panel-tools').hidden=true
  delete $('state').dataset.health
  $('map-panel').hidden=true
  $('map-screen').replaceChildren()
  node=fleet.nodes.find(n=>n.id===$('node').value)
  const empty=!node
  $('node').disabled=empty
  $('refresh').hidden=empty
  $('empty-fleet').hidden=!empty
  $('station').textContent=node?.name || ''
  $('mode').textContent=empty?'':fleet.nodes.length+(fleet.nodes.length===1?' repeater':' repeaters')
  const names=Object.keys(pagesOf(node))
  if(!names.includes(page))page='Overview'
  if([...$('nav').children].map(b=>b.textContent).join('\n')!==names.join('\n'))
    $('nav').replaceChildren(...names.map(name=>{const b=el('button',name);b.onclick=()=>{page=name;select()};return b}))
  $('title').textContent=page
  for(const button of $('nav').children){
    button.disabled=empty
    button.setAttribute('aria-current',button.textContent===page?'page':'false')
  }
  // Keep the selection in the address so a reload or bookmark returns to it.
  const hash=empty?'':'#'+new URLSearchParams({node:node.id,page})
  if(location.hash!==hash)history.replaceState(null,'',hash||location.pathname)
  document.title=empty?'Relay Desk · openHop monitor':page+' · '+node.name+' · Relay Desk'
  if(empty){
    ++epoch
    busy=false
    $('state').textContent=''
    $('content').replaceChildren()
    return
  }
  refresh(true)
}
function setFleet(data,selected){
  fleet=data
  $('node').replaceChildren()
  for(const n of fleet.nodes){
    const o=el('option',n.name);o.value=n.id;$('node').append(o)
  }
  if(fleet.nodes.some(n=>n.id===selected))$('node').value=selected
  if(!fleet.nodes.length)page='Overview'
  select()
}
function renderManager(){
  const list=$('managed-list')
  list.replaceChildren()
  for(const n of fleet.nodes){
    const item=el('div',null,'row'),remove=el('button','Remove')
    remove.type='button';remove.setAttribute('aria-label','Remove '+n.name)
    remove.onclick=()=>{if(window.confirm('Remove '+n.name+' from Relay Desk?')) changeFleet('DELETE','api/repeaters/'+n.id)}
    item.append(el('span',n.name+(isMesh(n)?' · meshtasticd':'')),remove);list.append(item)
  }
  if(!list.children.length)list.append(el('p','No repeaters configured.','muted'))
}
function showKind(){
  const mesh=$('repeater-kind').value==='meshtasticd',address=$('repeater-url')
  $('repeater-url-label').textContent=mesh?'Host and port':'Repeater base URL'
  address.type=mesh?'text':'url'
  address.placeholder=mesh?'192.168.1.60:4403 or [fd00::60]:4403':'http://192.168.1.50:8000'
  $('repeater-token-label').hidden=$('repeater-token').hidden=mesh
}
let saving=false
async function changeFleet(method,url,body){
  if(saving)return
  saving=true
  const buttons=[...$('manager').querySelectorAll('button:not(#dismiss)')]
  buttons.forEach(b=>b.disabled=true)
  $('manager-status').textContent='Saving…'
  try{
    const response=await fetch(url,{method,headers:{'Content-Type':'application/json','X-Relay-Desk':'fleet'},body:JSON.stringify(body)})
    const data=await response.json().catch(()=>({}))
    if(!response.ok)throw Error(data.error||'Could not update the fleet (HTTP '+response.status+').')
    if(method==='POST')$('add-form').reset()
    setFleet(data,data.selected??node?.id);renderManager()
    $('manager-status').textContent=method==='POST'?'Repeater added.':'Repeater removed.'
  }catch(err){$('manager-status').textContent=err instanceof TypeError?'Dashboard unavailable. Try again.':err.message}
  finally{saving=false;buttons.forEach(b=>b.disabled=false)}
}
async function init(){
  try{
    fleet=await (await fetch('api/fleet')).json()
    $('manage').onclick=()=>{renderManager();$('manager-status').textContent='';$('manager').showModal()}
    $('empty-manage').onclick=$('manage').onclick
    $('dismiss').onclick=()=>$('manager').close()
    $('manager').addEventListener('close',()=>$('repeater-token').value='')
    $('add-form').onsubmit=e=>{
      e.preventDefault()
      const mesh=$('repeater-kind').value==='meshtasticd'
      changeFleet('POST','api/repeaters',{name:$('repeater-name').value,type:$('repeater-kind').value,url:$('repeater-url').value,apiKey:mesh?'':$('repeater-token').value})
    }
    $('repeater-kind').onchange=showKind
    $('add-form').addEventListener('reset',()=>setTimeout(showKind))
    showKind()
    $('panel-jump').onchange=e=>{
      const heading=document.getElementById(e.target.value)
      e.target.selectedIndex=0
      if(heading){heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'})}
    }
    const saved=new URLSearchParams(location.hash.slice(1))
    if(Object.values(fleet.kinds||{openhop:fleet.pages}).some(pages=>Object.hasOwn(pages,saved.get('page'))))page=saved.get('page')
    $('node').onchange=select;$('refresh').onclick=()=>refresh();setFleet(fleet,saved.get('node'))
    setInterval(()=>{if(!document.hidden)refresh()},30000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()-lastRefresh>30000)refresh()})
  }catch{$('state').textContent='Could not load repeater inventory. Reload to retry.'}
}
init()
