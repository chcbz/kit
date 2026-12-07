(() => {
'use strict';
const endpoint='https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/usbspec/ns-usbspec-_usb_endpoint_descriptor';
const config='https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/usbspec/ns-usbspec-_usb_configuration_descriptor';
const iso='https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/transfer-data-to-isochronous-endpoints';
const usb='https://www.usb.org/document-library/usb-20-specification';
const f=(key,label,value,type='text')=>[key,label,value,type];
function uint(raw,label,min,max){
  const s=String(raw??'').trim(),n=Number(s);
  if(!/^(?:\d{1,9}|0x[0-9a-f]{1,8})$/i.test(s)||n<min||n>max)throw Error(label+' needs a whole decimal or 0x-prefixed value from '+min+' through '+max+'.');
  return n;
}
function rows(raw,label,limit=10000){const s=String(raw??'').trim();if(!s||s.length>limit)throw Error('Supply '+label+' within '+limit+' characters.');return s.split(/\r?\n/);}
globalThis.KitPack=[
  {id:'usb-endpoint-address-direction-readback',title:'USB endpoint address direction readback',zh:'USB 端点地址与方向读回',
   desc:'Decode bEndpointAddress and transfer type from an endpoint descriptor’s bmAttributes low bits. Detects reserved address bits and distinguishes direction relative to the host. This is a field readback, not an endpoint legality or device check.',
   zhDesc:'解读 bEndpointAddress 和 bmAttributes 低两位的传输类型，提示保留位，并按主机视角解释方向。只读字段，不检查端点或设备整体是否合法。',
   evidence:[endpoint,'https://github.com/torvalds/linux/blob/master/include/uapi/linux/usb/ch9.h'],
   fields:[f('address','bEndpointAddress','0x83'),f('attributes','bmAttributes','0x03')],
   run({address,attributes}){
     const a=uint(address,'Endpoint address',0,255),b=uint(attributes,'Endpoint attributes',0,255),n=a&15;
     if(a&112)throw Error('Bits 6–4 of the supplied endpoint address are reserved.');
     return 'Endpoint number: '+n+'.\nAddress direction bit: '+(a&128?'IN (device to host).':'OUT (host to device).')+
       '\nTransfer type: '+['control','isochronous','bulk','interrupt'][b&3]+'.';
   },expected:'Endpoint number: 3.\nAddress direction bit: IN (device to host).\nTransfer type: interrupt.'},
  {id:'usb2-high-speed-periodic-packet-budget',title:'USB 2.0 high-speed periodic packet budget',zh:'USB 2.0 高速周期端点字节预算',
   desc:'Decode the payload and transaction multiplier in wMaxPacketSize for a high-speed USB 2.0 isochronous or interrupt endpoint. Reports nominal payload per serviced microframe. Not the service interval, sustained throughput, or SuperSpeed companion descriptor.',
   zhDesc:'解读 USB 2.0 高速同步／中断端点 wMaxPacketSize 中的单事务长度和事务倍数，输出每个服务微帧的名义字节数。不判断服务间隔、持续吞吐或 SuperSpeed companion。',
   evidence:[iso,'https://github.com/torvalds/linux/blob/master/include/uapi/linux/usb/ch9.h'],
   fields:[f('word','Decoded 16-bit wMaxPacketSize word','0x1400')],
   run({word}){
     const w=uint(word,'Packet size word',0,65535),len=w&2047,m=(w>>11)&3;
     if(w&57344||m===3)throw Error('Reserved bits or transaction multiplier encoding.');
     if(len<1||len>1024)throw Error('High-speed periodic payload must be between 1 and 1024 bytes per transaction for this preview.');
     return 'Bytes per transaction: '+len+'.\nTransaction opportunities: '+(m+1)+'.\nNominal payload per serviced microframe: '+len*(m+1)+' bytes.';
   },expected:'Bytes per transaction: 1024.\nTransaction opportunities: 3.\nNominal payload per serviced microframe: 3072 bytes.'},
  {id:'usb2-high-speed-periodic-interval-readback',title:'USB 2.0 high-speed periodic interval readback',zh:'USB 2.0 高速周期端点间隔读回',
   desc:'Decode bInterval for one high-speed USB 2.0 interrupt or isochronous endpoint: 2^(bInterval−1) microframes. This is the encoded period, not a measured host schedule. Excludes other speeds and transfer types.',
   zhDesc:'解读 USB 2.0 高速中断或同步端点的 bInterval：2^(bInterval−1) 个微帧。输出描述符编码周期，不是实测主机调度；不包含其他速率和传输类型。',
   evidence:[usb,iso],
   fields:[f('interval','bInterval (1–16)','4')],
   run({interval}){
     const v=uint(interval,'bInterval',1,16),count=2**(v-1),us=count*125;
     return 'Encoded period: '+count+' microframe(s).\nNominal duration: '+us+' µs ('+us/1000+' ms).';
   },expected:'Encoded period: 8 microframe(s).\nNominal duration: 1000 µs (1 ms).'},
  {id:'usb2-configuration-power-field-readback',title:'USB 2.0 configuration power field readback',zh:'USB 2.0 配置功耗声明读回',
   desc:'Decode the standard USB 2.0 configuration’s bMaxPower in 2 mA units and the self-powered and remote-wakeup flags. Compare with a supplied measured bus current. No USB-PD, SuperSpeed, inrush or electrical compliance verdict.',
   zhDesc:'按 2 mA 单位解读标准 USB 2.0 配置的 bMaxPower 和自供电、远程唤醒位，与提供的总线电流实测对照。不判断 USB-PD、SuperSpeed、浪涌或电气合规。',
   evidence:[config,usb],
   fields:[f('attributes','USB 2.0 configuration bmAttributes','0xe0'),f('power','USB 2.0 bMaxPower','0x32'),
     f('measured','Measured bus current in mA (optional)','104')],
   run({attributes,power,measured}){
     const a=uint(attributes,'Configuration attributes',0,255),p=2*uint(power,'Power code',0,255),s=String(measured??'').trim();
     if(!(a&128)||(a&31))throw Error('Standard USB 2.0 configuration requires bit 7 set and bits 4–0 clear.');
     if(s&&!/^\d{1,6}(?:\.\d{1,3})?$/.test(s))throw Error('Measured current needs a nonnegative decimal mA value.');
     return 'Declared maximum bus current: '+p+' mA.\nSelf-powered flag: '+(a&64?'set':'clear')+
       '. Remote wakeup flag: '+(a&32?'set':'clear')+'.'+(s?
       '\nMeasured bus current '+Number(s)+' mA is '+(Number(s)>p?'above':'at or below')+' the declared value.':'');
   },expected:'Declared maximum bus current: 100 mA.\nSelf-powered flag: set. Remote wakeup flag: set.\nMeasured bus current 104 mA is above the declared value.'},
  {id:'usb-iad-interface-number-coverage',title:'USB IAD interface number coverage',zh:'USB IAD 接口号连续覆盖核对',
   desc:'Check whether the supplied interface list covers an Interface Association Descriptor’s contiguous bFirstInterface through bInterfaceCount range. Repeated numbers may be alternate settings. Does not inspect ordering, device class or interface descriptors.',
   zhDesc:'核对已读接口是否覆盖 IAD 的 bFirstInterface 与 bInterfaceCount 所声明的连续区间。重复号可能是备用设置；不检查描述符顺序、设备类或接口内容。',
   evidence:['https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/usb-interface-association-descriptor'],
   fields:[f('first','bFirstInterface','2'),f('count','bInterfaceCount','3'),f('seen','Observed interface numbers (include alternate settings if present)','2,2,4,5')],
   run({first,count,seen}){
     const start=uint(first,'First interface',0,255),n=uint(count,'Interface count',1,255),end=start+n-1,s=String(seen??'').trim();
     if(end>255||!s||s.length>6000)throw Error('IAD range must fit a byte and include a nonempty observed list.');
     const list=s.split(/[,\s]+/).map(v=>uint(v,'Observed interface',0,255)),observed=new Set(list),missing=[];
     for(let k=start;k<=end;k++)if(!observed.has(k))missing.push(k);
     return 'Expected contiguous interface numbers: '+start+' through '+end+'.\n'+
       (missing.length?'Missing from supplied list: '+missing.join(', ')+'.':'Every expected interface number is present.')+'\n'+
       'Distinct supplied interface numbers outside this association: '+[...observed].filter(v=>v<start||v>end).length+'.';
   },expected:'Expected contiguous interface numbers: 2 through 4.\nMissing from supplied list: 3.\nDistinct supplied interface numbers outside this association: 1.'},
  {id:'usb-configuration-descriptor-length-walk',title:'USB configuration descriptor length walk',zh:'USB 配置描述符长度链核对',
   desc:'Walk bLength records within one copied standard configuration descriptor response. Checks wTotalLength, byte availability, and descriptor boundaries. No attached-device access, protocol traffic, or semantic parsing.',
   zhDesc:'对一份复制的标准配置描述符响应逐项走查 bLength，核对 wTotalLength、可用字节和描述符边界。不访问设备、不发协议数据或解释各项语义。',
   evidence:[config,usb],
   fields:[f('dump','Response beginning with standard configuration descriptor (hex)','09 02 19 00 01 01 00 80 32\n09 04 00 00 01 ff 00 00 00\n07 05 81 02 40 00 00','area')],
   run({dump}){
     const s=String(dump??'');
     if(s.length>18000)throw Error('The preview accepts short descriptor responses only.');
     const raw=s.trim().replace(/[ \r\n\t]/g,'');
     if(raw.length<18||raw.length>8192||!/^(?:[0-9a-f]{2})+$/i.test(raw))throw Error('Supply 9–4096 complete bytes as hex.');
     const b=raw.match(/../g).map(x=>parseInt(x,16));
     if(b[0]!==9||b[1]!==2)throw Error('Expected a nine-byte configuration descriptor of type 02 at the start.');
     const total=b[2]+256*b[3];
     if(total<9)throw Error('wTotalLength is smaller than the configuration header.');
     const check=Math.min(total,b.length),out=[];
     let i=0,count=0;
     while(i<check){
       if(i+2>check||b[i]<2){out.push('Incomplete or invalid descriptor header at byte '+i+'.');break;}
       if(i+b[i]>check){out.push('Descriptor at byte '+i+' crosses the '+(check===total?'declared end':'available end')+'.');break;}
       count++;i+=b[i];
     }
     if(total!==b.length)out.push(total>b.length?'Capture is short by '+(total-b.length)+' bytes.':'Capture has '+(b.length-total)+' bytes after the declared configuration.');
     return 'Declared configuration bytes: '+total+'. Captured: '+b.length+'.\nWalked complete records: '+count+'.\n'+
       (out.join('\n')||'Descriptor lengths exactly cover the declared configuration.');
   },expected:'Declared configuration bytes: 25. Captured: 25.\nWalked complete records: 3.\nDescriptor lengths exactly cover the declared configuration.'},
  {id:'hid-report-bit-and-id-length-budget',title:'USB HID report bit and ID length budget',zh:'USB HID 报告位宽与 ID 字节预算',
   desc:'Calculate packed bytes for one HID report type and one ID from explicit Report Size × Report Count entries, including constant padding entries supplied by you. Adds an ID byte only when present. Does not parse report descriptor items or infer omitted padding.',
   zhDesc:'用给定的 Report Size × Report Count（含显式 padding）计算单一 HID 报告类型和单 ID 的打包字节数；有 ID 时才加一个字节。不解析描述符项，也不补猜 padding。',
   evidence:['https://www.usb.org/document-library/device-class-definition-hid-111','https://docs.kernel.org/hid/hidintro.html#collections-report-ids-and-evdev-events'],
   fields:[f('id','Report ID byte (1–255) or none','5'),f('fields','Report Size bits, Report Count; one row per item','1,3\n1,5\n8,3','area')],
   run({id,fields}){
     const no=String(id??'').trim()==='none';
     if(!no)uint(id,'Report ID',1,255);
     const list=rows(fields,'one report’s field rows');
     if(list.length>500)throw Error('Review at most 500 items.');
     let bits=0;
     for(const [i,row] of list.entries()){
       const a=row.split(',');
       if(a.length!==2)throw Error('Row '+(i+1)+' needs size,count.');
       bits+=uint(a[0],'Report size',1,65535)*uint(a[1],'Report count',1,65535);
     }
     const bytes=Math.ceil(bits/8);
     return 'Declared payload bits: '+bits+'.\nMinimum payload bytes: '+bytes+'.\nWire bytes including chosen ID: '+(bytes+(no?0:1))+'.'+
       (bits%8?'\nNot byte-aligned; verify explicit report padding.':'');
   },expected:'Declared payload bits: 32.\nMinimum payload bytes: 4.\nWire bytes including chosen ID: 5.'}
];
})();
