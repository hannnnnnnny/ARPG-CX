// A manual miss with an enemy in range must stay a miss across button
// release. Only the browser clock and wharf checkpoint are supplied.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:3,heavy:0,rune:0,style:1});
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;

        window.frameCount=count=>{
            for(let i=0;i<count;i++)frame(t+=1000/30+.02);
        };
    });
    const key=page.keyboard;
    const begin=async()=>{
        await page.goto(url);
        await page.tap('#resume');
    };
    const tick=(count=1)=>page.evaluate(count=>{
        frameCount(count);
        return {x:read(8),aim:read(45),sweep:read(47),lamp:read(54),origin:read(56),
            pending:read(61),roll:read(12),hits:read(29),cool:read(48),lift:read(50)};
    },count);
    await begin();
    await key.down('d');
    await tick(31);
    await key.up('d');
    await key.down('j');
    assert((await tick()).aim);
    await key.press('Space');
    await key.press('e');
    await key.up('j');
    const miss=await tick();
    assert.equal(Math.abs(miss.sweep),32);
    assert(miss.lamp<miss.x && !miss.hits && miss.lift===3);
    assert(!(await tick()).aim);
    assert.equal((await tick(10)).hits,0);

    await begin();
    await key.down('d');
    await key.press('Shift');
    await tick(6);
    await key.up('d');
    await key.down('j');
    await tick();
    await key.press('e');
    const queued=await tick();
    assert(queued.roll===1 && queued.pending===1);
    await key.up('j');
    const landed=await tick();
    assert(!landed.aim && landed.lamp<landed.origin && landed.origin>queued.x);
    assert(!landed.roll && !landed.pending && landed.lift===3);

    await begin();
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
    const centre=async (id,number)=>{
        const r=await page.locator('#'+id).boundingBox();
        return {x:r.x+r.width/2,y:r.y+r.height/2,id:number};
    };
    const atk=await centre('atk',1),left={...atk,x:atk.x-35},lamp=await centre('throw',2);
    await touch('Start',atk);
    await touch('Move',left);
    assert((await tick()).aim);
    await touch('Start',left,lamp);
    await touch('End');
    const cast=await tick();
    assert(cast.lamp<cast.x && cast.lift===3);
    assert(!(await tick()).aim);

    await begin();
    await touch('Start',atk);
    await touch('Move',left);
    await touch('Start',left,lamp);
    await touch('Cancel');
    const cancelled=await tick();
    assert(!cancelled.aim && !cancelled.cool && !cancelled.hits);
    await key.down('i');
    await key.down('j');
    await key.press('Space');
    await key.up('i');
    await key.up('j');
    assert.equal((await tick()).sweep,-24);
    await key.press('e');
    assert((await tick()).lamp>cancelled.x,'assisted throw after a released aim');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'left swing, roll, touch, cancel, diagonal and return to assist',miss.x,miss.lamp,landed.lamp);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[844,390]])await check(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
