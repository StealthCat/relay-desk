// A dependency-free, read-mostly client for the Meshtastic stream API that meshtasticd serves on TCP port 4403.
import net from 'node:net'
import {randomInt} from 'node:crypto'

const HARDWARE={
  0:'UNSET',1:'TLORA_V2',2:'TLORA_V1',3:'TLORA_V2_1_1P6',4:'TBEAM',5:'HELTEC_V2_0',6:'TBEAM_V0P7',7:'T_ECHO',8:'TLORA_V1_1P3',9:'RAK4631',
  10:'HELTEC_V2_1',11:'HELTEC_V1',12:'LILYGO_TBEAM_S3_CORE',13:'RAK11200',14:'NANO_G1',15:'TLORA_V2_1_1P8',16:'TLORA_T3_S3',17:'NANO_G1_EXPLORER',
  18:'NANO_G2_ULTRA',19:'LORA_TYPE',20:'WIPHONE',21:'WIO_WM1110',22:'RAK2560',23:'HELTEC_HRU_3601',24:'HELTEC_WIRELESS_BRIDGE',25:'STATION_G1',
  26:'RAK11310',27:'MAKERFABS_TRACKER',28:'MAKERFABS_RESERVED',29:'CANARYONE',30:'RP2040_LORA',31:'STATION_G2',32:'LORA_RELAY_V1',33:'T_ECHO_PLUS',
  34:'PPR',35:'GENIEBLOCKS',36:'NRF52_UNKNOWN',37:'PORTDUINO',38:'ANDROID_SIM',39:'DIY_V1',40:'NRF52840_PCA10059',41:'DR_DEV',42:'M5STACK',
  43:'HELTEC_V3',44:'HELTEC_WSL_V3',45:'BETAFPV_2400_TX',46:'BETAFPV_900_NANO_TX',47:'RPI_PICO',48:'HELTEC_WIRELESS_TRACKER',
  49:'HELTEC_WIRELESS_PAPER',50:'T_DECK',51:'T_WATCH_S3',52:'PICOMPUTER_S3',53:'HELTEC_HT62',54:'EBYTE_ESP32_S3',55:'ESP32_S3_PICO',56:'CHATTER_2',
  57:'HELTEC_WIRELESS_PAPER_V1_0',58:'HELTEC_WIRELESS_TRACKER_V1_0',59:'UNPHONE',60:'TD_LORAC',61:'CDEBYTE_EORA_S3',62:'TWC_MESH_V4',
  63:'NRF52_PROMICRO_DIY',64:'RADIOMASTER_900_BANDIT_NANO',65:'HELTEC_CAPSULE_SENSOR_V3',66:'HELTEC_VISION_MASTER_T190',
  67:'HELTEC_VISION_MASTER_E213',68:'HELTEC_VISION_MASTER_E290',69:'HELTEC_MESH_NODE_T114',70:'SENSECAP_INDICATOR',71:'TRACKER_T1000_E',72:'RAK3172',
  73:'WIO_E5',74:'RADIOMASTER_900_BANDIT',75:'ME25LS01_4Y10TD',76:'RP2040_FEATHER_RFM95',77:'M5STACK_COREBASIC',78:'M5STACK_CORE2',79:'RPI_PICO2',
  80:'M5STACK_CORES3',81:'SEEED_XIAO_S3',82:'MS24SF1',83:'TLORA_C6',84:'WISMESH_TAP',85:'ROUTASTIC',86:'MESH_TAB',87:'MESHLINK',88:'XIAO_NRF52_KIT',
  89:'THINKNODE_M1',90:'THINKNODE_M2',91:'T_ETH_ELITE',92:'HELTEC_SENSOR_HUB',93:'MUZI_BASE',94:'HELTEC_MESH_POCKET',95:'SEEED_SOLAR_NODE',
  96:'NOMADSTAR_METEOR_PRO',97:'CROWPANEL',98:'LINK_32',99:'SEEED_WIO_TRACKER_L1',100:'SEEED_WIO_TRACKER_L1_EINK',101:'MUZI_R1_NEO',102:'T_DECK_PRO',
  103:'T_LORA_PAGER',104:'M5STACK_RESERVED',105:'WISMESH_TAG',106:'RAK3312',107:'THINKNODE_M5',108:'HELTEC_MESH_SOLAR',109:'T_ECHO_LITE',
  110:'HELTEC_V4',111:'M5STACK_C6L',112:'M5STACK_CARDPUTER_ADV',113:'HELTEC_WIRELESS_TRACKER_V2',114:'T_WATCH_ULTRA',115:'THINKNODE_M3',
  116:'WISMESH_TAP_V2',117:'RAK3401',118:'RAK6421',119:'THINKNODE_M4',120:'THINKNODE_M6',121:'MESHSTICK_1262',122:'TBEAM_1_WATT',
  123:'T5_S3_EPAPER_PRO',124:'TBEAM_BPF',125:'MINI_EPAPER_S3',126:'TDISPLAY_S3_PRO',127:'HELTEC_MESH_NODE_T096',128:'MESH_TRACKER_X1',
  129:'THINKNODE_M7',130:'THINKNODE_M8',131:'THINKNODE_M9',132:'HELTEC_V4_R8',133:'HELTEC_MESH_NODE_T1',134:'STATION_G3',135:'T_IMPULSE_PLUS',
  136:'T_ECHO_CARD',137:'SEEED_WIO_TRACKER_L2',138:'CROWPANEL_P4',139:'HELTEC_MESH_TOWER_V2',140:'MESHNOLOGY_W10',141:'HELTEC_RC32',142:'HELTEC_RC52',
  143:'HELTEC_RCC6',144:'SEEED_WIO_TRACKER_L1_PRO_1W',145:'MESHNOLOGY_W12',146:'MESHPAGER_X2',147:'T_CONNECT_PRO',148:'AXIOMETA_GENESIS_MINI',
  149:'MAKERFABS_NOMAD_TERMINAL',150:'THINKNODE_MX',151:'NODARA',152:'HELTEC_MESH_POCKET_V2',153:'MESHNOLOGY_W15',154:'M5STACK_SOLAR_NODE',
  254:'VIRTUAL_NODE',255:'PRIVATE_HW'
}
const ROLE=['CLIENT','CLIENT_MUTE','ROUTER','ROUTER_CLIENT','REPEATER','TRACKER','SENSOR','TAK','CLIENT_HIDDEN','LOST_AND_FOUND','TAK_TRACKER','ROUTER_LATE','CLIENT_BASE']
const REGION=['UNSET','US','EU_433','EU_868','CN','JP','ANZ','KR','TW','RU','IN','NZ_865','TH','LORA_24','UA_433','UA_868','MY_433','MY_919','SG_923','PH_433','PH_868','PH_915','ANZ_433','KZ_433','KZ_863','NP_865','BR_902','ITU1_2M','ITU2_2M','EU_866','EU_874','EU_917','EU_N_868','ITU3_2M','ITU1_70CM','ITU2_70CM','ITU3_70CM','ITU2_125CM']
const PRESET=['LONG_FAST','LONG_SLOW','VERY_LONG_SLOW','MEDIUM_SLOW','MEDIUM_FAST','SHORT_SLOW','SHORT_FAST','LONG_MODERATE','SHORT_TURBO','LONG_TURBO','LITE_FAST','LITE_SLOW','NARROW_FAST','NARROW_SLOW','TINY_FAST','TINY_SLOW','MEDIUM_TURBO']

// Field tables follow meshtastic/protobufs. Fields that are not listed, including every key and PSK, are skipped.
const floats=(names,first=1)=>Object.fromEntries(names.map((name,i)=>[first+i,[name,'float']]))
const User={1:['id','string'],2:['long_name','string'],3:['short_name','string'],5:['hw_model',HARDWARE],6:['is_licensed','bool'],7:['role',ROLE]}
const Position={1:['latitude_i','sfixed32'],2:['longitude_i','sfixed32'],3:['altitude','int'],4:['time','fixed32'],
  5:['location_source',['LOC_UNSET','LOC_MANUAL','LOC_INTERNAL','LOC_EXTERNAL']],11:['pdop','uint'],12:['hdop','uint'],
  15:['ground_speed','uint'],16:['ground_track','uint'],19:['sats_in_view','uint'],23:['precision_bits','uint']}
const DeviceMetrics={1:['battery_level','uint'],2:['voltage','float'],3:['channel_utilization','float'],4:['air_util_tx','float'],5:['uptime_seconds','uint']}
const LocalStats={1:['uptime_seconds','uint'],2:['channel_utilization','float'],3:['air_util_tx','float'],4:['num_packets_tx','uint'],
  5:['num_packets_rx','uint'],6:['num_packets_rx_bad','uint'],7:['num_online_nodes','uint'],8:['num_total_nodes','uint'],
  9:['num_rx_dupe','uint'],10:['num_tx_relay','uint'],11:['num_tx_relay_canceled','uint'],12:['heap_total_bytes','uint'],
  13:['heap_free_bytes','uint'],14:['num_tx_dropped','uint'],15:['noise_floor','int']}
const HostMetrics={1:['uptime_seconds','uint'],2:['freemem_bytes','uint'],3:['diskfree1_bytes','uint'],4:['diskfree2_bytes','uint'],
  5:['diskfree3_bytes','uint'],6:['load1','uint'],7:['load5','uint'],8:['load15','uint'],9:['user_string','string']}
const EnvironmentMetrics={...floats(['temperature','relative_humidity','barometric_pressure','gas_resistance','voltage','current']),
  7:['iaq','uint'],...floats(['distance','lux','white_lux','ir_lux','uv_lux'],8),13:['wind_direction','uint'],
  ...floats(['wind_speed','weight','wind_gust','wind_lull','radiation','rainfall_1h','rainfall_24h'],14),21:['soil_moisture','uint'],22:['soil_temperature','float']}
const PowerMetrics=floats([1,2,3,4,5,6,7,8].flatMap(n=>['ch'+n+'_voltage','ch'+n+'_current']))
const Telemetry={1:['time','fixed32'],2:['device_metrics',DeviceMetrics],3:['environment_metrics',EnvironmentMetrics],
  5:['power_metrics',PowerMetrics],6:['local_stats',LocalStats],8:['host_metrics',HostMetrics]}
const Data={1:['portnum','uint'],2:['payload','bytes']}
const MeshPacket={1:['from','fixed32'],4:['decoded',Data],7:['rx_time','fixed32'],8:['rx_snr','float']}
const NodeInfo={1:['num','uint'],2:['user',User],3:['position',Position],4:['snr','float'],5:['last_heard','fixed32'],
  6:['device_metrics',DeviceMetrics],8:['via_mqtt','bool'],9:['hops_away','uint']}
const MyNodeInfo={1:['my_node_num','uint'],8:['reboot_count','uint'],13:['pio_env','string'],15:['nodedb_count','uint']}
const DeviceMetadata={1:['firmware_version','string'],4:['has_wifi','bool'],5:['has_bluetooth','bool'],6:['has_ethernet','bool'],7:['role',ROLE],9:['hw_model',HARDWARE]}
const LoRaConfig={1:['use_preset','bool'],2:['modem_preset',PRESET],3:['bandwidth','uint'],4:['spread_factor','uint'],5:['coding_rate','uint'],
  6:['frequency_offset','float'],7:['region',REGION],8:['hop_limit','uint'],9:['tx_enabled','bool'],10:['tx_power','int'],
  11:['channel_num','uint'],12:['override_duty_cycle','bool'],13:['sx126x_rx_boosted_gain','bool'],14:['override_frequency','float'],
  104:['ignore_mqtt','bool'],105:['config_ok_to_mqtt','bool']}
const DeviceConfig={1:['role',ROLE],6:['rebroadcast_mode',['ALL','ALL_SKIP_DECODING','LOCAL_ONLY','KNOWN_ONLY','NONE','CORE_PORTNUMS_ONLY']],
  7:['node_info_broadcast_secs','uint'],9:['is_managed','bool'],11:['tzdef','string']}
const PositionConfig={1:['position_broadcast_secs','uint'],2:['position_broadcast_smart_enabled','bool'],3:['fixed_position','bool'],
  5:['gps_update_interval','uint'],13:['gps_mode',['DISABLED','ENABLED','NOT_PRESENT']]}
const Config={1:['device',DeviceConfig,true],2:['position',PositionConfig,true],6:['lora',LoRaConfig,true]}
const ChannelSettings={3:['name','string'],5:['uplink_enabled','bool'],6:['downlink_enabled','bool']}
const Channel={1:['index','int'],2:['settings',ChannelSettings,true],3:['role',['DISABLED','PRIMARY','SECONDARY']]}
const FromRadio={2:['packet',MeshPacket],3:['my_info',MyNodeInfo],4:['node_info',NodeInfo],5:['config',Config],
  7:['config_complete_id','uint'],8:['rebooted','bool'],10:['channel',Channel,true],13:['metadata',DeviceMetadata,true]}

function varint(buf,i) {
  let value=0n
  for(let shift=0n;shift<70n;shift+=7n) {
    if(i>=buf.length) break
    const byte=buf[i++]
    value|=BigInt(byte&127)<<shift
    if(byte<128) return [value,i]
  }
  throw RangeError('Invalid varint')
}
function* fields(buf) {
  let i=0
  while(i<buf.length) {
    let tag,value
    ;[tag,i]=varint(buf,i)
    const wire=Number(tag&7n)
    if(wire===0) [value,i]=varint(buf,i)
    else if(wire===1 || wire===5 || wire===2) {
      let size=wire===1?8:4
      if(wire===2) {[size,i]=varint(buf,i);size=Number(size)}
      if(i+size>buf.length) throw RangeError('Truncated field')
      value=buf.subarray(i,i+=size)
    } else throw RangeError('Unsupported wire type')
    yield [Number(tag>>3n),wire,value]
  }
}
const kinds={
  uint:[0,v=>Number(v)],
  int:[0,v=>Number(BigInt.asIntN(64,v))],
  bool:[0,v=>v!==0n],
  // A float carries about seven significant digits. Rounding avoids readings such as 3.299999952316284.
  float:[5,v=>Number(v.readFloatLE().toPrecision(6))],
  fixed32:[5,v=>v.readUInt32LE()],
  sfixed32:[5,v=>v.readInt32LE()],
  string:[2,v=>v.toString('utf8').slice(0,200)],
  bytes:[2,v=>v]
}
const zero={uint:0,int:0,bool:false,float:0,fixed32:0,sfixed32:0,string:''}
// proto3 leaves zero values off the wire. With fill, those fields read as their defaults instead of going missing.
export function decode(buf,schema,fill=false) {
  const out={}
  for(const [number,wire,value] of fields(buf)) {
    const spec=schema[number]
    if(!spec) continue
    const [name,type,nestedFill]=spec
    if(typeof type==='string') {if(wire===kinds[type][0]) out[name]=kinds[type][1](value)}
    else if(Array.isArray(type) || type===HARDWARE) {if(wire===0) out[name]=type[Number(value)]??Number(value)}
    else if(wire===2) out[name]=decode(value,type,nestedFill)
  }
  if(fill) for(const [name,type] of Object.values(schema)) {
    if(name in out) continue
    if(typeof type==='string') {if(type in zero) out[name]=zero[type]}
    else if(Array.isArray(type) || type===HARDWARE) out[name]=type[0]
  }
  return out
}

function encodeVarint(n) {
  const bytes=[]
  for(n=BigInt(n);n>127n;n>>=7n) bytes.push(Number(n&127n)|128)
  bytes.push(Number(n))
  return Buffer.from(bytes)
}
// Wire types: 0 takes an integer, 2 a Buffer, 5 an unsigned 32-bit integer.
export function field(number,wire,value) {
  const tag=encodeVarint(number<<3|wire)
  if(wire===0) return Buffer.concat([tag,encodeVarint(value)])
  if(wire===2) return Buffer.concat([tag,encodeVarint(value.length),value])
  const fixed=Buffer.alloc(4)
  fixed.writeUInt32LE(value)
  return Buffer.concat([tag,fixed])
}
export function frame(body) {
  const head=Buffer.from([0x94,0xc3,0,0])
  head.writeUInt16BE(body.length,2)
  return Buffer.concat([head,body])
}
// The device may write plain log text between frames, so resynchronize on the two start bytes.
export function takeFrames(buf) {
  const frames=[]
  for(;;) {
    const start=buf.indexOf(0x94)
    if(start<0) {buf=Buffer.alloc(0);break}
    if(start) buf=buf.subarray(start)
    if(buf.length<4) break
    const size=buf.readUInt16BE(2)
    if(buf[1]!==0xc3 || size>512) {buf=buf.subarray(1);continue}
    if(buf.length<4+size) break
    frames.push(buf.subarray(4,4+size))
    buf=buf.subarray(4+size)
  }
  return [frames,buf]
}

const TELEMETRY_APP=67, POSITION_APP=3, NODEINFO_APP=4
const pick=(source,names)=>Object.fromEntries(names.filter(([from])=>source?.[from]!==undefined).map(([from,to=from])=>[to,source[from]]))
const usable=p=>Number.isFinite(p?.latitude_i) && Number.isFinite(p?.longitude_i) && (p.latitude_i!==0 || p.longitude_i!==0)
const battery=m=>m?.battery_level===undefined?{}:m.battery_level>100?{external_power:true}:{battery_percent:m.battery_level}
function deviceMetrics(m) {
  return {...battery(m),...pick(m,[['voltage'],['channel_utilization','channel_utilization_percent'],['air_util_tx','air_util_tx_percent'],['uptime_seconds']])}
}
function own(d) { return d.nodes.get(d.my?.my_node_num) }

export const views={
  stats(d) {
    const s=d.telemetry.local_stats?.value, m=d.telemetry.device_metrics?.value, user=own(d)?.user, lora=d.config.lora
    return {
      radio_status:'connected',
      site_name:user?.long_name,
      node_id:user?.id,
      version:d.metadata?.firmware_version,
      hardware:d.metadata?.hw_model??user?.hw_model,
      role:d.config.device?.role??d.metadata?.role,
      radio_type:'Meshtastic'+(lora?' · '+(lora.use_preset?lora.modem_preset:'custom')+' · '+lora.region:''),
      uptime_secs:s?.uptime_seconds??m?.uptime_seconds,
      packets_received:s?.num_packets_rx,
      packets_sent:s?.num_packets_tx,
      utilization_percent:s?.channel_utilization??m?.channel_utilization,
      air_util_tx_percent:s?.air_util_tx??m?.air_util_tx,
      noise_floor_dbm:s?.noise_floor,
      crc_error_count:s?.num_packets_rx_bad,
      forwarded_count:s?.num_tx_relay,
      dropped_count:s?.num_tx_dropped,
      nodes_online:s?.num_online_nodes,
      nodes_total:s?.num_total_nodes??d.nodes.size
    }
  },
  gps(d) {
    const p=own(d)?.position, fixed=d.config.position?.fixed_position===true || p?.location_source==='LOC_MANUAL'
    if(!usable(p)) return {position:null,status:{fix_valid:false,gps_mode:d.config.position?.gps_mode}}
    return {
      position:{latitude:p.latitude_i/1e7,longitude:p.longitude_i/1e7,...pick(p,[['altitude','altitude_m']])},
      status:{fix_valid:true,gps_mode:d.config.position?.gps_mode,...pick(p,[['sats_in_view','satellites'],['time','fix_time'],['pdop'],['hdop'],['ground_speed'],['ground_track'],['precision_bits']])},
      position_meta:{source:fixed?'manual_config':p.location_source}
    }
  },
  radio(d) {
    const s=d.telemetry.local_stats?.value
    return {
      lora:d.config.lora,
      channel_activity:pick(s,[['channel_utilization','channel_utilization_percent'],['air_util_tx','air_util_tx_percent'],['noise_floor','noise_floor_dbm'],
        ['num_packets_rx','packets_received'],['num_packets_rx_bad','packets_received_bad'],['num_rx_dupe','duplicates_received'],
        ['num_packets_tx','packets_sent'],['num_tx_relay','packets_relayed'],['num_tx_relay_canceled','relays_canceled'],['num_tx_dropped','packets_dropped']]),
      channels:d.channels.filter(c=>c && c.role!=='DISABLED').map(c=>({index:c.index,name:c.settings?.name || (c.role==='PRIMARY'?'(default)':''),role:c.role,
        uplink_enabled:c.settings?.uplink_enabled??false,downlink_enabled:c.settings?.downlink_enabled??false}))
    }
  },
  nodes(d) {
    return [...d.nodes.values()].filter(n=>n.num!==d.my?.my_node_num).sort((a,b)=>(b.last_heard||0)-(a.last_heard||0)).map(n=>({
      name:n.user?.long_name??'!'+n.num.toString(16).padStart(8,'0'),
      short_name:n.user?.short_name??null,
      id:n.user?.id??null,
      last_heard:n.last_heard??null,
      hops_away:n.hops_away??(n.via_mqtt?null:0),
      snr_db:n.snr??null,
      via_mqtt:n.via_mqtt===true,
      role:n.user?.role??'CLIENT',
      hardware:n.user?.hw_model??null,
      battery_percent:battery(n.device_metrics).battery_percent??null,
      voltage:n.device_metrics?.voltage??null,
      latitude:usable(n.position)?n.position.latitude_i/1e7:null,
      longitude:usable(n.position)?n.position.longitude_i/1e7:null
    }))
  },
  telemetry(d) {
    const t=d.telemetry, out={}
    if(t.device_metrics) out.device_metrics=deviceMetrics(t.device_metrics.value)
    for(const key of ['environment_metrics','power_metrics']) if(t[key]) out[key]=t[key].value
    if(t.local_stats) out.mesh_statistics=pick(t.local_stats.value,[['num_online_nodes','nodes_online'],['num_total_nodes','nodes_total'],
      ['num_packets_rx','packets_received'],['num_packets_tx','packets_sent'],['channel_utilization','channel_utilization_percent'],
      ['air_util_tx','air_util_tx_percent'],['noise_floor','noise_floor_dbm']])
    out.received=Object.fromEntries(Object.entries(t).map(([key,entry])=>[key+'_time_ms',entry.time]))
    return out
  },
  device(d) {
    const user=own(d)?.user, s=d.telemetry.local_stats?.value, h=d.telemetry.host_metrics?.value
    const out={node:{...pick(user,[['long_name'],['short_name'],['id']]),role:d.config.device?.role??d.metadata?.role,
      hardware:d.metadata?.hw_model??user?.hw_model,...pick(d.metadata,[['firmware_version'],['has_wifi'],['has_ethernet'],['has_bluetooth']]),
      ...pick(d.my,[['pio_env','build'],['reboot_count'],['nodedb_count','known_nodes']]),
      uptime_seconds:s?.uptime_seconds??d.telemetry.device_metrics?.value.uptime_seconds}}
    if(s) out.firmware_memory=pick(s,[['heap_total_bytes'],['heap_free_bytes']])
    if(h) out.host={...pick(h,[['uptime_seconds'],['freemem_bytes','free_memory_bytes'],['diskfree1_bytes','disk_free_bytes'],
      ['diskfree2_bytes','disk_2_free_bytes'],['diskfree3_bytes','disk_3_free_bytes'],['user_string','custom_reading']]),
      load_average:{one_minute:(h.load1||0)/100,five_minutes:(h.load5||0)/100,fifteen_minutes:(h.load15||0)/100}}
    out.connection={address:d.address,connected_time_ms:d.connected}
    return out
  },
  config(d) {
    return {...d.config,channels:views.radio(d).channels}
  }
}
const live=new Set(['stats','radio','telemetry','device'])

function gate() {
  let open
  const promise=new Promise(resolve=>{open=resolve})
  return {promise,open}
}
function within(promise,ms) {
  let timer
  return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(resolve,ms)})]).finally(()=>clearTimeout(timer))
}

// One session holds one TCP connection, opened by the first read and closed after five minutes without a reader.
export function openSession(base,{onStats=()=>{},connect=net.connect,idleMs=300000}={}) {
  const url=new URL(base), host=url.hostname.replace(/^\[|\]$/g,''), port=Number(url.port)
  let socket=null, phase='idle', error='', data, ready=gate(), answer=null, nonce=0, asked=0, attempted=0, idle, deadline
  function send(body) { socket?.write(frame(body)) }
  function stop(next,message='') {
    clearTimeout(deadline)
    const old=socket
    socket=null
    old?.destroy()
    phase=next
    error=message
    ready.open()
    answer?.open()
  }
  function start() {
    attempted=Date.now()
    phase='connecting'
    ready=gate()
    data={address:host+':'+port,connected:null,my:null,metadata:null,config:{},channels:[],nodes:new Map(),telemetry:{}}
    let buffer=Buffer.alloc(0)
    const s=socket=connect({host,port})
    s.unref()
    s.setKeepAlive(true,30000)
    deadline=setTimeout(()=>{if(s===socket) stop('failed','Connection timed out')},5500)
    s.on('connect',()=>{
      if(s!==socket) return
      clearTimeout(deadline)
      // A large node database takes a while to arrive, but a peer that never finishes is not a Meshtastic node.
      deadline=setTimeout(()=>{if(s===socket && phase==='connecting') stop('failed','No Meshtastic response')},60000)
      deadline.unref()
      data.connected=Date.now()
      wantConfig()
    })
    s.on('data',chunk=>{
      if(s!==socket) return
      let frames
      ;[frames,buffer]=takeFrames(Buffer.concat([buffer,chunk]))
      for(const body of frames) {
        // A frame this client cannot decode is dropped. The connection continues.
        try {if(s===socket) receive(decode(body,FromRadio))} catch {}
      }
    })
    s.on('error',()=>{})
    s.on('close',()=>{if(s===socket) stop('failed',phase==='ready'?'Connection closed by the node':'Connection failed')})
  }
  function wantConfig() {
    // 69420 and 69421 select partial downloads, so stay clear of them.
    nonce=randomInt(100000,2**31)
    send(field(3,0,nonce))
  }
  function askStats() {
    const mine=data.my?.my_node_num
    if(!mine) return
    asked=Date.now()
    answer=gate()
    // A telemetry request addressed to the node itself is answered locally and never transmitted.
    const request=Buffer.concat([field(1,0,TELEMETRY_APP),field(2,2,field(6,2,Buffer.alloc(0))),field(3,0,1)])
    send(field(1,2,Buffer.concat([field(2,5,mine),field(4,2,request),field(6,5,randomInt(1,2**32))])))
  }
  function receive(message) {
    if(message.my_info) data.my=message.my_info
    if(message.metadata) data.metadata=message.metadata
    if(message.config) Object.assign(data.config,message.config)
    if(message.channel && message.channel.index>=0 && message.channel.index<16) data.channels[message.channel.index]=message.channel
    if(message.node_info?.num!==undefined && (data.nodes.has(message.node_info.num) || data.nodes.size<2000))
      data.nodes.set(message.node_info.num,{...data.nodes.get(message.node_info.num),...message.node_info})
    if(message.config_complete_id===nonce && phase==='connecting') {phase='ready';ready.open()}
    if(message.rebooted) wantConfig()
    if(message.packet?.decoded?.payload) packet(message.packet)
  }
  function packet(p) {
    const mine=data.my?.my_node_num, from=p.from||mine, node=data.nodes.get(from), {portnum,payload}=p.decoded
    if(node && from!==mine) {
      if(p.rx_time) node.last_heard=p.rx_time
      if(p.rx_snr!==undefined) node.snr=p.rx_snr
    }
    if(portnum===TELEMETRY_APP) {
      const t=decode(payload,{...Telemetry,6:['local_stats',LocalStats,true]})
      if(from!==mine) {if(node && t.device_metrics) node.device_metrics=t.device_metrics;return}
      const time=Date.now()
      for(const key of ['device_metrics','environment_metrics','power_metrics','local_stats','host_metrics']) if(t[key]) data.telemetry[key]={time,value:t[key]}
      if(t.local_stats) {
        // Firmware without a noise floor reading leaves the field at zero.
        if(t.local_stats.noise_floor===0) delete t.local_stats.noise_floor
        onStats({time,rx:t.local_stats.num_packets_rx,tx:t.local_stats.num_packets_tx})
        answer?.open()
      }
    } else if(node && portnum===POSITION_APP) node.position=decode(payload,Position)
    else if(node && portnum===NODEINFO_APP) node.user=decode(payload,User)
  }
  return {
    async read(path) {
      if(phase==='closed') return {ok:false,error:'Connection closed'}
      clearTimeout(idle)
      idle=setTimeout(()=>{if(phase!=='closed') stop('idle')},idleMs)
      idle.unref()
      if(phase==='idle' || (phase==='failed' && Date.now()-attempted>=5000)) start()
      if(phase==='connecting') await within(ready.promise,5500)
      if(phase==='connecting') return {ok:false,error:'Still receiving node data'}
      if(phase!=='ready') return {ok:false,error:error||'Connection failed'}
      if(live.has(path)) {
        // The node accepts a telemetry request every ten seconds and pushes local statistics only every fifteen minutes.
        if(Date.now()-asked>=30000) askStats()
        if(answer) await within(answer.promise,2000)
        if(phase!=='ready') return {ok:false,error:error||'Connection failed'}
      }
      return {ok:true,value:views[path](data)}
    },
    close() {
      clearTimeout(idle)
      stop('closed')
    }
  }
}
