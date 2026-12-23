// CDP touch replay at 30 simulated ticks / second. Capture every other tick at 15 fps.
const fs=require('fs'),http=require('http'),{chromium}=require('playwright'),assert=require('node:assert/strict');
// Pass the comparison directory as a third argument to verify that
// the same input still produces the same motion, strikes and threat clocks.
assert(process.argv[3],'usage: node tests/mobile/reel.cjs file.html outDir [baselineDir]');
const html=fs.readFileSync(process.argv[2]),out=process.argv[3];
const server=http.createServer((q,r)=>{r.setHeader('content-type','text/html;charset=utf-8');r.end(html)});
async function reel(browser,width,height){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
    let queue=[],time=0;
    window.requestAnimationFrame=f=>queue.push(f);
    window.next=()=>{
        const batch=queue;queue=[];time+=1000/30+.000001;
        for(const f of batch)f(time);
        const s=sceneView;
        const foes=[];
        for(let i=16;s[i];i+=16)if(s[i]<=3)foes.push([s[i],s[i+4],s[i+14],s[i+15]]);
        return [read(14),read(8),read(9),read(11),read(12),read(10),read(29),read(42),read(39),read(3),read(45),foes,mode];
    };
 });
 await p.goto('http://127.0.0.1:'+server.address().port);
 const wide=width>height;
 await p.locator('#trial').tap();
 await p.locator(wide?'#cleaver':'#go').tap();
 const c=await p.context().newCDPSession(p);
 let down=false;
 async function press(id,x=0,y=0){
   const b=await p.locator('#'+id).boundingBox();
   const send=(t,dx=0,dy=0)=>c.send('Input.dispatchTouchEvent',{type:'touch'+t,touchPoints:[{id:1,x:b.x+b.width/2+dx,y:b.y+b.height/2+dy}]});
   await send('Start');
   if(x||y)await send('Move',x,y);
   down=true;
 }
 async function up(){
   if(down)await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   down=false;
 }
 const dir=out+'/'+width;
 fs.mkdirSync(dir,{recursive:true});
 const log=[];
 for(let t=0;t<300;t++){
   if(t===8)await press('pad',30,0);
   if(t===19){await up();await press('pad',-30,0)}
   if(t===24)await up();
   if(t===27)await p.locator('#roll').tap();
   if(t===37)await press('atk',-31,0);
   if(t===44)await up();
   if(t===46)await press('atk');
   const state=await p.evaluate(()=>next());
   log.push(state);
   if(t%2===0 && !process.env.TRACE){
      const shot=await c.send('Page.captureScreenshot',{format:'jpeg',quality:93,fromSurface:true});
      fs.writeFileSync(dir+'/'+String(t/2).padStart(3,'0')+'.jpg',Buffer.from(shot.data,'base64'));
   }
 }
 await up();
 fs.writeFileSync(dir+'/ticks.json',JSON.stringify(log));
 const authoritative=rows=>rows.map(row=>row.slice(0,11));
 if(process.argv[4]){
   const before=JSON.parse(fs.readFileSync(process.argv[4]+'/'+width+'/ticks.json'));
   assert.deepEqual(authoritative(log),authoritative(before));
 }
 assert(log.some(row=>row[4]>0)&&log.some(row=>row[10])&&log.some(row=>row[9]>0));
 console.log(width,log.length,'ticks, first strike',log.find(row=>row[6]>0)[0]);
 assert.deepEqual(errors,[]);
 await p.close();
}
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{for(const [w,h] of [[390,844],[844,390]])await reel(browser,w,h)}
 finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
