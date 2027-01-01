// Drive visible chapter controls. Supply only the frame clock, a standard
// gamepad and a checkpoint in an isolated two-page context.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:3,heavy:1,rune:7,style:0});
    const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.mask=0;
        window.samplePad=bits=>{
            mask=bits;
            for(let i=0;i<3;i++)frame(t+=1000/30);
        };
        Object.defineProperty(navigator,'getGamepads',{value:()=>[{mapping:'standard',
            axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:!!(mask&(1<<i))}))}]});
    });
    const pad=bits=>page.evaluate(bits=>{
        samplePad(0);
        samplePad(bits);
        return [mode,beat,heavy,document.activeElement.id,stepMode];
    },bits);
    const navigate=async page=>{await page.goto(url);};
    const begin=async()=>{
        await navigate(page);
        await page.waitForSelector('#go');
        await pad(0);
    };
    const down=1<<13;
    await begin();
    const tap=async id=>{
        const button=page.locator('#'+id);
        assert(await button.isVisible(),id);
        const b=await button.boundingBox();
        assert(b.x>=0&&b.y>=0&&b.x+b.width<=width+.5&&b.y+b.height<=height+.5,id);
        await button.tap();
    };
    const shot=async name=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'});
    };
    const saved=()=>page.evaluate(()=>localStorage.getItem(saveKey));
    const advance=async()=>{
        await page.keyboard.down('d');
        await page.evaluate(()=>{for(let i=0;i<13;i++)samplePad(0)});
        await page.keyboard.up('d');
    };
    await tap('resume');
    await advance();
    await tap('pause');
    const frozen=()=>page.evaluate(()=>[beat,read(14),read(1),read(8),read(6)]);
    const before=await frozen();
    await shot('pause');
    await tap('leave');
    await shot('confirm');
    assert.match(await page.innerText('#modal'),/渡口.*战斗/);
    assert.equal((await pad(1))[0],'pause');
    assert.deepEqual(await frozen(),before);
    await tap('leave');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>mode),'pause');
    await tap('retry');
    assert.equal((await pad(512))[0],'pause');
    await tap('retry');
    await tap('confirm');
    assert.deepEqual(await frozen(),[3,0,120,88,7]);
    assert.equal(await saved(),save);
    await advance();
    await page.evaluate(()=>{for(let i=0;i<500&&mode==='play';i++)samplePad(0)});
    assert.equal(await page.evaluate(()=>mode),'loss');
    await shot('loss');
    await tap('leave');
    assert.equal((await pad(2))[0],'loss');
    await tap('leave');
    await tap('confirm');
    assert.equal(await saved(),save);
    await tap('go');
    await tap('pause');
    assert.equal(await page.locator('#retry').count(),0);
    await tap('leave');
    assert.match(await page.innerText('#modal'),/未保存/);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>mode),'pause');
    await tap('leave');
    await tap('confirm');
    assert.equal(await saved(),save);
    await tap('resume');
    assert.deepEqual(await frozen(),[3,0,120,88,7]);
    await tap('pause');
    await tap('leave');
    const chord=await pad(down|1);
    assert.equal(chord[0],'leave');
    assert.equal(chord[3],'confirm');
    assert.equal((await pad(1))[0],'start');
    assert.equal(await page.evaluate(()=>{samplePad(1);return mode}),'start');
    assert.equal(await saved(),save);
    // A second page changes the slot with confirmation still displayed.
    await tap('resume');
    await tap('pause');
    await tap('leave');
    await pad(down);
    const other=await context.newPage();
    const future=JSON.stringify({version:2,beat:11});
    await navigate(other);
    await other.evaluate(raw=>localStorage.setItem(saveKey,raw),future);
    await page.waitForFunction(()=>$('modal').innerText.includes('已更改')&&
        document.activeElement.id==='go',null,{timeout:5000,polling:50});
    assert.equal((await pad(1))[0],'pause');
    assert.equal(await saved(),future);
    await other.close();
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'confirmation, cancel, retry, loss, unsaved exit, restore, held A and external change');
    await context.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[568,320]])await check(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
