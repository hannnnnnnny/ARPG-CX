// Drive visible chapter controls. Supply only the frame clock, a standard
// gamepad and an opt-in checkpoint to exercise the extra title row.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:3,heavy:1,rune:7,style:0});
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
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
    const begin=async()=>{
        await page.goto(url);
        await page.waitForSelector('#go');
        await pad(0);
    };
    const up=1<<12,down=1<<13,left=1<<14,right=1<<15;
    await begin();
    assert.deepEqual((await pad(1)).slice(0,3),['play',0,0]);
    assert.equal(await page.evaluate(()=>{samplePad(1);return mode}),'play');
    assert.equal((await pad(1))[0],'talk');
    await begin();
    assert.equal((await pad(right))[3],'cleaver');
    assert.equal((await pad(left))[3],'go');
    await pad(right);
    assert.deepEqual((await pad(1)).slice(0,3),['play',0,1]);
    await begin();
    assert.equal((await pad(down))[3],'trial');
    assert.equal((await pad(down))[3],'resume');
    assert.equal((await pad(right))[3],'remember');
    await pad(left);
    assert.deepEqual((await pad(1)).slice(0,3),['play',3,1]);
    await page.keyboard.press('Escape');
    await page.tap('#cord');
    const confirm=await pad(1);
    assert.equal(confirm[0],'pause');
    assert.equal(confirm[4],false);
    assert.equal((await pad(down))[3],'guide');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'solid');
    assert.equal((await pad(left))[3],'retry');
    assert.equal((await pad(right))[3],'guide');
    assert.equal((await pad(right))[3],'leave');
    assert.equal((await pad(left))[3],'guide');
    assert.equal((await pad(1))[0],'guide');
    assert.equal((await pad(1))[3],'guide');
    assert.equal((await pad(up))[3],'cord');
    await begin();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'mute');
    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(()=>[mode,mute]),['start',true]);
    await page.tap('#go');
    await page.tap('#mute');
    await page.keyboard.press('Space');
    assert.deepEqual(await page.evaluate(()=>[mode,mute,localStorage.getItem(saveKey)]),['talk',false,save]);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'title, held confirm, weapons, save, mixed input, focus, audio button');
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
