// Drive the built chapter through browser input. Only the clock, a valid
// continuation and the standard Gamepad API are supplied by the harness.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height){
    const save={version:1,beat:3,heavy:1,step:true,rune:7,style:0};
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:JSON.stringify(save)}]}]}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.run=n=>{while(n-->0)frame(t+=1000/30)};
        window.mask=0;
        Object.defineProperty(navigator,'getGamepads',{value:()=>[{mapping:'standard',
            axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:!!(mask&(1<<i))}))}]});
    });
    const tap=async id=>{
        const el=page.locator('#'+id);
        await el.waitFor();
        const r=await el.boundingBox();
        assert(r.x>=0&&r.y>=0&&r.x+r.width<=width+.5&&r.y+r.height<=height+.5,id);
        await el.tap();
    };
    const key=k=>page.keyboard.press(k);
    const tick=(n=1)=>page.evaluate(n=>{run(n);return [mode,read(8),keyboard,read(14)]},n);
    const pad=bits=>page.evaluate(bits=>{mask=bits;run(2);return mode},bits);
    await page.goto(url);
    await tap('go');
    await tap('pause');
    await tap('guide');
    assert.match(await page.locator('#modal').innerText(),/空格互动/);
    await tap('go');
    await tap('go');
    await page.reload();
    await tap('resume');
    await page.keyboard.down('d');
    await key('ArrowRight');
    const pos=(await tick(4))[1];
    assert((await tick(5))[1]>pos);
    await page.keyboard.up('d');
    await page.keyboard.down('Space');
    await key('1');
    assert.equal((await tick())[2],4096);
    await key('Escape');
    const frozen=await tick();
    assert.equal(frozen[0],'pause');
    await tap('guide');
    assert.match(await page.locator('#modal').innerText(),/跃灯/);
    assert.equal((await tick(18))[3],frozen[3]);
    await key('Escape');
    await key('Escape');
    await page.keyboard.up('Space');
    assert.deepEqual((await tick()).slice(0,3),['play',frozen[1],0]);
    assert.equal(await pad(512),'pause');
    assert.equal(await pad(512),'pause');
    await pad(0);
    assert.equal(await pad(512),'play');
    await pad(0);
    await key('e');
    await tick(6);
    const arc=()=>page.evaluate(()=>[$('pulse').classList.contains('armed'),
        parseFloat($('pulse').style.getPropertyValue('--remaining')),
        getComputedStyle($('pulse'),'::after').backgroundImage]);
    const full=await arc();
    assert(full[0]&&full[2].includes('conic-gradient'));
    await tick(20);
    assert((await arc())[1]<full[1]);
    await page.evaluate(()=>{for(let i=0;i<70&&read(48)>3;i++)run(1)});
    assert.equal(await page.evaluate(()=>read(48)),3);
    await pad(16|32);
    await pad(0);
    await tick(4);
    assert(await page.evaluate(()=>read(48)>50&&read(49)>30));
    assert.equal((await tick(1600))[0],'loss');
    await key('2');
    assert.equal((await tick())[0],'loss');
    await key('1');
    assert.deepEqual(await page.evaluate(()=>[mode,read(1)===read(2),remember,JSON.parse(localStorage.getItem(saveKey))]),
        ['play',true,true,save]);
    await tap('throw');
    await tick(6);
    await page.evaluate(()=>{for(let i=0;i<100&&read(51)>1;i++)run(1)});
    assert.equal(await page.evaluate(()=>read(51)),1);
    assert(!(await arc())[0]);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS',width,height,'guide, aliases, pause, lamp window, pair, retry');
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        for(const [w,h] of [[320,568],[568,320],[1280,720]])
            await check(browser,'http://127.0.0.1:'+server.address().port,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
