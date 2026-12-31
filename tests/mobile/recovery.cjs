// Check the flask via touch, Q and Y. Supply only the frame clock, a standard
// gamepad and an opt-in checkpoint to exercise the wharf encounter.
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
        window.mask=0;
        window.samplePad=(bits,count)=>{
            mask=bits;
            for(let i=0;i<count;i++)frame(t+=1000/30);
        };
        Object.defineProperty(navigator,'getGamepads',{value:()=>[{mapping:'standard',
            axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:!!(mask&(1<<i))}))}]});
    });
    await page.goto(url);
    await page.tap('#resume');
    await page.tap('#mute');
    const tick=(count=1,mask=0)=>page.evaluate(([count,mask])=>{
        samplePad(mask,count);
        return {hp:read(1),max:read(2),potions:read(5),roll:read(12),cd:read(4),
            label:$('heal').innerText,glow:$('hp').classList.contains('drank'),
            dodge:$('roll').lastElementChild.innerText,x:read(8),time:read(14)};
    },[count,mask]);
    const drink=async()=>{
        if(width===320)await page.tap('#heal');
        if(width===844)await page.keyboard.press('q');
        return tick(1,width===568?8:0);
    };
    // First take both wharf attacks, then drink during retreat.
    await page.keyboard.down('d');
    await tick(42);
    await page.keyboard.up('d');
    const injured=await tick(20);
    assert(injured.hp<injured.max && injured.potions===1);
    await page.keyboard.down('a');
    await page.keyboard.press('Shift');
    const rolling=await tick();
    assert.equal(rolling.roll,8);
    const healed=await drink();
    assert.equal(healed.hp,healed.max);
    assert(healed.roll===7 && healed.x<rolling.x && !healed.potions);
    assert(healed.glow && healed.label==='已回血');
    await page.keyboard.press('Escape');
    assert.equal((await tick(8)).time,healed.time);
    await page.keyboard.press('Escape');
    const landed=await tick(8);
    assert(!landed.roll && landed.glow);
    const last=await tick(landed.cd-1);
    assert.equal(last.cd,1);
    assert.equal(last.dodge,'0.1s');
    assert(!last.glow && last.label==='药水 0');
    const empty=await drink();
    assert.equal(empty.dodge,'闪避');
    assert(!empty.glow && empty.label==='已用尽');
    await page.keyboard.up('a');
    await page.reload();
    await page.tap('#resume');
    await tick();
    const full=await drink();
    assert(full.hp===full.max && full.potions===1 && !full.glow && full.label==='已满血');
    assert.equal(await page.evaluate(()=>localStorage.getItem(saveKey)),save);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,injured.hp,'to',healed.hp,'roll',healed.roll,'flask',healed.potions,
        'pause, last cooldown, empty, full and reload');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[844,390],[568,320]])await check(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
