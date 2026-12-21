// A valid local stop skips the approach. Use one tap and walking only so a
// heavy weapon's own impacts and interrupts cannot mask the sentinel event.
const fs=require('node:fs'),http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const html=fs.readFileSync(process.argv[2]||'build/mobile/index.html');
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function test(browser,url,width,height,heavy,evade){
    const stop=JSON.stringify({version:1,beat:8,rune:0,style:0,heavy});
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        reducedMotion:width===844?'reduce':'no-preference',
        storageState:{cookies:[],origins:[{origin:url,localStorage:[{name:'draemvorn.chapter1.v1',value:stop}]}]}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let now=0,frame;
        window.requestAnimationFrame=fn=>{frame=fn;};
        window.next=()=>frame(now+=1000/30);
        window.notes=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
            notes.push([Object.keys(bank).find(k=>bank[k]===this.buffer),read(14)]);
            return start.apply(this,args);
        };
    });
    await page.goto(url);
    await page.locator('#resume').tap();
    await page.locator('#atk').tap();
    const shot=async label=>{
        if(!process.env.SHOTS)return;
        const png=await page.evaluate(()=>{paint();return canvas.toDataURL().split(',')[1];});
        fs.writeFileSync(process.env.SHOTS+'/'+width+'-sentinel-'+label+'.png',Buffer.from(png,'base64'));
    };
    const tell=await page.evaluate(()=>{
        next();next();
        if(read(29)||notes.some(n=>['impact','crush'].includes(n[0])))throw Error('air hit');
        for(let i=0;i<300&&!read(42);i++)next();
        if(!read(42))throw Error('missing sentinel warning');
        for(let i=0;i<12;i++)next();
        return [read(42),read(39),read(1),read(14),document.querySelector('#hint').textContent];
    });
    assert(tell[0]>20&&tell[1]===0&&tell[4].includes('蓄力'));
    await shot('warning');
    if(evade){
        const r=await page.locator('#pad').boundingBox();
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
            {id:1,x:r.x+r.width*.17,y:r.y+r.height*.5}]});
    }
    const end=await page.evaluate(()=>{
        for(let i=0;i<60&&read(42);i++){
            if(read(39))throw Error('early contact');
            next();
        }
        return [read(42),read(39),read(1),read(14),notes.filter(n=>n[0]==='crush'),
            read(8),read(9),read(40),read(41),canvas.getContext('webgl').getError()];
    });
    assert.equal(end[0],0);
    assert.equal(end[3]-tell[3],tell[0]);
    assert.equal(end[9],0);
    if(evade){
        assert.equal(end[1],0);
        assert.deepEqual(end[4],[]);
        assert.equal(end[2],tell[2]);
    }else{
        assert.equal(end[1],7);
        assert.deepEqual(end[4],[['crush',end[3]]]);
        assert(end[2]<tell[2]);
        assert.deepEqual(end.slice(5,7),end.slice(7,9));
    }
    await shot(evade?'miss':'contact');
    console.log('PASS',width,heavy,evade?'walk clear':'contact',JSON.stringify({tell,end}));
    assert.deepEqual(errors,[]);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        for(const [w,h] of [[390,844],[844,390]])
            for(const evade of [false,true])
                await test(browser,'http://127.0.0.1:'+server.address().port,w,h,+(w===844),evade);
    }finally{server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
