import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {once} from 'node:events'
import {Readable} from 'node:stream'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {decode,field,frame,takeFrames} from '../meshtastic.mjs'

const text=(number,value)=>field(number,2,Buffer.from(value))
const float=(number,value)=>{const b=Buffer.alloc(4);b.writeFloatLE(value);return field(number,5,b.readUInt32LE())}
const signed=(number,value)=>{const b=Buffer.alloc(4);b.writeInt32LE(value);return field(number,5,b.readUInt32LE())}
const message=(number,...parts)=>field(number,2,Buffer.concat(parts))
const ME=0x0a0b0c0d, PEER=0x11223344

test('frames survive log text, split chunks and oversized lengths',()=>{
  const a=frame(field(7,0,5)), b=frame(message(3,field(1,0,ME)))
  const stream=Buffer.concat([Buffer.from('boot log\n'),Buffer.from([0x94,0x00,0x94,0xc3,0xff,0xff]),a,b])
  let [frames,rest]=takeFrames(stream.subarray(0,stream.length-3))
  assert.equal(frames.length,1)
  ;[frames,rest]=takeFrames(Buffer.concat([rest,stream.subarray(stream.length-3)]))
  assert.equal(frames.length,1);assert.equal(rest.length,0)
  assert.throws(()=>decode(Buffer.from([0x0a,0x05,0x01]),{}))
  assert.deepEqual(decode(Buffer.concat([field(1,0,7),field(99,0,1)]),{1:['n','uint'],2:['flag','bool']},true),{n:7,flag:false})
})

test('a meshtasticd node is read over its TCP stream',{skip:process.env.SKIP_LOOPBACK==='1'},async t=>{
  const requests=[]
  let closed=0
  const node=net.createServer(socket=>{
    let buffer=Buffer.alloc(0)
    socket.on('error',()=>{})
    socket.on('close',()=>closed++)
    socket.on('data',chunk=>{
      let frames
      ;[frames,buffer]=takeFrames(Buffer.concat([buffer,chunk]))
      for(const body of frames){
        const request=decode(body,{1:['packet',{2:['to','fixed32'],4:['decoded',{1:['portnum','uint'],2:['payload','bytes'],3:['want_response','bool']}]}],3:['want_config_id','uint']})
        requests.push(request)
        if(request.want_config_id){
          const user=message(2,text(1,'!0a0b0c0d'),text(2,'Attic node'),text(3,'ATT'),field(5,0,37))
          const position=message(3,signed(1,515000000),signed(2,-1200000),field(3,0,42),field(5,0,2),field(19,0,9))
          socket.write(Buffer.concat([
            Buffer.from('INFO | debug text between frames\n'),
            frame(message(3,field(1,0,ME),field(8,0,4))),
            frame(message(13,text(1,'2.7.15.567b8ea'),field(9,0,37))),
            frame(message(4,field(1,0,ME),user,position)),
            frame(message(4,field(1,0,PEER),message(2,text(2,'Hilltop')),float(4,6.25),field(5,5,1750000000),field(9,0,1))),
            frame(message(5,message(6,field(1,0,1),field(7,0,3),field(8,0,3),message(999,text(1,'ignored'))))),
            frame(message(5,message(8,text(2,'private-key-material')))),
            frame(message(10,message(2,text(2,'channel-psk'),text(3,'Ops')),field(3,0,1))),
            frame(Buffer.from([0xff,0xff,0xff])),
            frame(field(7,0,request.want_config_id))
          ]))
        }
        if(request.packet){
          const stats=message(6,field(1,0,3600),float(2,12.5),field(4,0,8),field(6,0,2),field(15,0,BigInt.asUintN(64,-97n)))
          socket.write(frame(message(2,field(1,5,ME),message(4,field(1,0,67),field(2,2,stats)))))
        }
      }
    })
  })
  node.listen(0,'127.0.0.1');await once(node,'listening')
  t.after(()=>node.close())
  const dir=await mkdtemp(join(tmpdir(),'relay-mesh-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  process.env.OPENHOP_DATA=join(dir,'state')
  process.env.OPENHOP_CONFIG=join(dir,'seed.json')
  const address='127.0.0.1:'+node.address().port
  await writeFile(process.env.OPENHOP_CONFIG,JSON.stringify([{name:'Attic',type:'meshtasticd',url:address},{name:'Web',url:'http://web.example'}]))
  const {handleRequest}=await import('../server.mjs?meshtastic')
  async function call(method,url,body){
    const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))])
    Object.assign(req,{method,url,headers:{host:'localhost','x-relay-desk':'fleet','content-type':'application/json'}})
    let status,data
    await handleRequest(req,{writeHead(s){status=s},end(raw){data=JSON.parse(raw)}})
    return {status,data}
  }
  const get=async(id,path)=>(await call('GET','/api/reading?'+new URLSearchParams({node:id,path}))).data
  const fleet=(await call('GET','/api/fleet')).data
  assert.deepEqual(fleet.nodes.map(n=>n.kind),['meshtastic','openhop'])
  assert.deepEqual(fleet.kinds.meshtastic.Overview,['stats'])

  const [stats,radio]=await Promise.all([get('1','stats'),get('1','radio')])
  assert.equal(stats.ok,true)
  assert.deepEqual([stats.value.site_name,stats.value.version,stats.value.hardware],['Attic node','2.7.15.567b8ea','PORTDUINO'])
  assert.deepEqual([stats.value.uptime_secs,stats.value.packets_received,stats.value.packets_sent,stats.value.crc_error_count],[3600,0,8,2])
  assert.equal(stats.value.noise_floor_dbm,-97);assert.equal(stats.value.utilization_percent,12.5)
  assert.equal(stats.value.radio_type,'Meshtastic · LONG_FAST · EU_868')
  assert.deepEqual(stats.history.map(h=>[h.rx,h.tx]),[[0,8]])
  assert.deepEqual(radio.value.channels,[{index:0,name:'Ops',role:'PRIMARY',uplink_enabled:false,downlink_enabled:false}])
  assert.equal(radio.value.lora.hop_limit,3);assert.equal(radio.value.lora.tx_enabled,false)
  // One configuration download and one statistics request, however many readers arrive together.
  assert.equal(requests.filter(r=>r.want_config_id).length,1)
  const asks=requests.filter(r=>r.packet)
  assert.equal(asks.length,1);assert.equal(asks[0].packet.to,ME)
  assert.deepEqual([asks[0].packet.decoded.portnum,asks[0].packet.decoded.want_response],[67,true])

  const gps=(await get('1','gps')).value
  assert.deepEqual(gps.position,{latitude:51.5,longitude:-0.12,altitude_m:42});assert.equal(gps.status.satellites,9)
  const nodes=(await get('1','nodes')).value
  assert.equal(nodes.length,1)
  assert.deepEqual([nodes[0].name,nodes[0].snr_db,nodes[0].last_heard,nodes[0].hops_away],['Hilltop',6.25,1750000000,1])
  const config=await get('1','config')
  assert.ok(!JSON.stringify(config).includes('private-key-material'));assert.ok(!JSON.stringify(config).includes('channel-psk'))
  assert.equal((await get('1','device')).value.node.reboot_count,4)
  assert.equal((await call('GET','/api/reading?node=1&path=hardware_stats')).status,404)
  assert.equal((await call('GET','/api/reading?node=2&path=nodes')).status,404)

  const api='/api/repeaters'
  assert.equal((await call('POST',api,{name:'Bad',type:'meshtasticd',url:'http://x.example/path'})).status,400)
  assert.equal((await call('POST',api,{name:'Bad',type:'meshtasticd',url:'10.0.0.9',apiKey:'token'})).status,400)
  assert.equal((await call('POST',api,{name:'Same',type:'meshtasticd',url:'tcp://'+address+'/'})).status,409)
  const added=await call('POST',api,{name:'Shed',type:'meshtasticd',url:'[::1]'})
  assert.equal(added.status,201);assert.equal(added.data.nodes.at(-1).kind,'meshtastic')
  const {openInventory}=await import('../inventory.mjs')
  assert.equal((await openInventory([],process.env.OPENHOP_DATA)).nodes()[0].base,'tcp://[::1]:4403')
  const v6=await openInventory([{type:'meshtasticd',url:'FD00::60'},{type:'meshtasticd',url:'[fd00::61]:14403'},{type:'meshtasticd',url:'tcp://2001:db8::1:4403'},{url:'http://[FD00::50]:8000/'}],join(dir,'v6'))
  assert.deepEqual(v6.nodes().map(n=>n.base),['tcp://[fd00::60]:4403','tcp://[fd00::61]:14403','tcp://[2001:db8::1:4403]:4403','http://[fd00::50]:8000'])
  await assert.rejects(v6.add({name:'Zone',type:'meshtasticd',url:'fe80::1%eth0'}),/host/)
  await assert.rejects(v6.add({name:'Bare',url:'http://fd00::50:8000'}),/square brackets/)

  assert.equal((await call('DELETE',api+'/1')).status,200)
  for(let i=0;i<50 && !closed;i++) await new Promise(resolve=>setTimeout(resolve,20))
  assert.equal(closed,1)
  await call('DELETE',api+'/'+added.data.selected)
})

test('an unreachable meshtasticd node reports a connection failure',{skip:process.env.SKIP_LOOPBACK==='1'},async()=>{
  const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening')
  const port=probe.address().port
  probe.close();await once(probe,'close')
  const {openSession}=await import('../meshtastic.mjs')
  const session=openSession('tcp://127.0.0.1:'+port)
  assert.deepEqual(await session.read('stats'),{ok:false,error:'Connection failed'})
  session.close()
  assert.equal((await session.read('stats')).ok,false)
})
