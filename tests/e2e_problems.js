// Problem mode labs (problems-data.js, problem-mode.js): every starter builds and fails at least one check, every reference solution
// (src/problems/<id>.c) passes all of them, and typical mistakes fail the right check with a useful message. Needs the compile server's toolchain.
const fs=require('fs'),cp=require('child_process'),path=require('path'),http=require('http');const {load}=require('./harness');
const root=path.join(__dirname,'..'),PORT=3300+Math.floor(Math.random()*500);
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(!c)fails++};
const post=body=>new Promise((res,rej)=>{const b=JSON.stringify(body),r=http.request({port:PORT,path:'/api/compile',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(b)}},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res(JSON.parse(d)))});r.on('error',rej);r.end(b)});
(async()=>{
 const srv=cp.spawn('node',['server.js'],{cwd:root,env:{...process.env,PORT:String(PORT),RATE:'1000'},stdio:'ignore'});
 try{for(let i=0;i<50;i++){try{await new Promise((r,j)=>http.get({port:PORT,path:'/api/health'},x=>{x.resume();x.on('end',r)}).on('error',j));break}catch(e){await new Promise(r=>setTimeout(r,100))}}
  const T=await load();const J=js=>JSON.parse(T.ev(`JSON.stringify((()=>{${js}})())`));
  const ids=J('return Object.keys(PROBLEMS)');
  const run=async(id,code,label)=>{const tg=J(`return BOARDS[PROBLEMS["${id}"].board].target`);const r=await post({code,opt:'Os',target:tg});if(!r.ok){console.log(r.log);return null}
   const t0=Date.now(),res=J(`return pfCheckBytes("${id}",b64("${r.bin}"))`);res.ms=Date.now()-t0;return res};
  const show=r=>r?r.list.map(x=>(x.ok?'+':'-')+x.t+(x.msg?' ['+x.msg+']':'')).join(' | ')+(r.halted?' HALT '+r.halted:''):'build failed';
  for(const id of ids){
   const st=await run(id,J(`return PROBLEMS["${id}"].starter`));
   if(process.env.SHOW)console.log('  starter:',show(st));ck(id+': the starter builds and fails at least one check',st&&!st.halted&&st.list.some(x=>!x.ok)&&st.list.filter(x=>!x.ok).every(x=>x.msg.length>10),show(st));
   const so=await run(id,fs.readFileSync(path.join(root,'src/problems',id+'.c'),'utf8'));
   ck(id+': the reference solution passes every check ('+(so?so.ms:'-')+' ms)',so&&!so.halted&&so.list.every(x=>x.ok),show(so));
  }
  // typical mistakes: the matching check fails and its message points at the fix
  const sol=id=>fs.readFileSync(path.join(root,'src/problems',id+'.c'),'utf8');
  const mistake=async(id,name,edit,check,re)=>{const src=edit(sol(id));if(src===sol(id))throw new Error('mistake "'+name+'" did not change the code');const r=await run(id,src);
   const c=r&&r.list.find(x=>x.t===check);ck(id+', '+name+': "'+check+'" fails and says '+re,!!c&&!c.ok&&re.test(c.msg),show(r))};
  await mistake('lpc1768-2-8','no debounce',s=>s.replace(/for \(;;\) \{[\s\S]*\n    \}\n\}/,'int prev = 1;\n    for (;;) {\n        int now = (LPC_GPIO1->FIOPIN & BTN) ? 1 : 0;\n        if (prev && !now) { led = (led + 1) & 3; show(led); }\n        prev = now;\n    }\n}'),'Each press moves the light one LED on',/bounces/);
  await mistake('lpc1768-2-8','no wait for the release',s=>s.replace(/while \(!\(LPC_GPIO1->FIOPIN & BTN\)\);[^\n]*\n[^\n]*\n/,''),'Holding the button moves the light only once',/held|release/);
  await mistake('lpc1768-2-8','no wait for the release (the press check says why)',s=>s.replace(/while \(!\(LPC_GPIO1->FIOPIN & BTN\)\);[^\n]*\n[^\n]*\n/,''),'Each press moves the light one LED on',/held/);
  await mistake('lpc1768-2-8','counting past P1.21',s=>s.replace('(led + 1) & 3','led + 1 < 4 ? led + 1 : 3'),'After P1.21 the light goes back to P1.18',/back on P1.18/);
  await mistake('lpc1768-1-6','SysTick reload left at 4 MHz',s=>s.replace('100000 - 1','4000 - 1'),'The LED on P1.18 changes every 100 ms',/100000 - 1/);
  await mistake('lpc1768-1-6','no flash setup',s=>s.replace(/    LPC_SC->FLASHCFG[^\n]*\n/,''),'The flash is set up for 100 MHz',/5/);
  await mistake('lpc1768-1-6','PLL0 never connected',s=>s.replace('LPC_SC->PLL0CON = 3; pll0_feed();','pll0_feed();'),'CCLK is 100 MHz',/never connected/);
  await mistake('lpc1768-1-6','M = 20 instead of 25',s=>s.replace('(25 - 1)','(20 - 1)'),'CCLK is 100 MHz',/never locks.*240 MHz/);
  await mistake('lpc1768-1-6','CCLKCFG = 3 (divide by 4)',s=>s.replace('LPC_SC->CCLKCFG = 3 - 1;','LPC_SC->CCLKCFG = 4 - 1;'),'CCLK is 100 MHz',/75\.0 MHz/);
  await mistake('lpc-uart0-hello','no fractional divider',s=>s.replace(/    LPC_UART0->FDR[^\n]*\n/,''),'9600 baud',/10417 baud/);
  await mistake('lpc-uart0-hello','divisor latch left open',s=>s.replace('LPC_UART0->LCR = 3;','/* LCR = 3 */'),'8 data bits, no parity, 1 stop bit',/still open|divisor latch/);
  await mistake('lpc-uart0-hello','no TXD0 pin',s=>s.replace(/    LPC_PINCON->PINSEL0[^\n]*\n/,''),'P0.2 is set to TXD0',/PINSEL0/);
  await mistake('bp-systick-ms','SysTick on HCLK / 8',s=>s.replace('SysTick->CTRL = 7;','SysTick->CTRL = 3;'),'SysTick ticks every 1 ms with its interrupt',/CLKSOURCE/);
  await mistake('bp-systick-ms','LOAD = 8000',s=>s.replace('8000 - 1','8000'),'SysTick ticks every 1 ms with its interrupt',/8000 - 1/);
  await mistake('lpc1768-2-7','no delay between on and off',s=>s.replace(/delay_ms\(250\);/g,''),'About 250 ms on and 250 ms off',/µs|wait/);
  await mistake('bp-blink-pc13','no port C clock',s=>s.replace(/    RCC->APB2ENR[^\n]*\n/,''),'Port C has its clock',/IOPCEN/);
 }finally{srv.kill()}
 console.log(fails?fails+' FAILED':'ALL PASSED');process.exit(fails?1:0)})().catch(e=>{console.log('FAIL crashed: '+e.stack);process.exit(1)});
