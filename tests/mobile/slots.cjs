const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function run(browser,url){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await context.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=(n=1)=>{while(n--)frame(t+=1000/30+.01)};
    });
    const open=async()=>{
        const page=await context.newPage();
        await page.goto(url);
        return page;
    };
    const stored=p=>p.evaluate(()=>localStorage.getItem(saveKey));
    const gate=async p=>{
        if(await p.evaluate(()=>mode==='pause'))await p.tap('#go');
        await p.keyboard.down('d');
        await p.evaluate(()=>walk(80));
        await p.keyboard.up('d');
        await p.tap('#use');
    };
    const title=await open();
    await title.tap('#remember');
    const old=await open();
    await old.tap('#remember');
    await old.tap('#go');
    await old.tap('#use');
    await old.tap('#go');
    assert.equal(JSON.parse(await stored(old)).beat,1);
    await title.waitForSelector('#resume',{timeout:4000});
    assert.equal(await title.getAttribute('#remember','aria-pressed'),'false');
    const fresh=await open();
    await fresh.tap('#resume');
    await gate(fresh);
    await fresh.keyboard.down('Space');
    await fresh.evaluate(()=>walk(170));
    await fresh.keyboard.up('Space');
    await fresh.tap('#use');
    await fresh.tap('#bolt');
    const level=await stored(fresh);
    console.log('new',level);
    assert.equal(JSON.parse(level).beat,3);
    await fresh.tap('#pause');
    await fresh.tap('#cord');
    await title.waitForFunction(()=>document.getElementById('resume').innerText.includes('雷击'),null,{polling:20});
    const best=await stored(fresh);
    console.log('changed cord',best);
    assert.deepEqual(JSON.parse(best),{...JSON.parse(level),step:true});
    await fresh.tap('#go');
    await gate(old);
    console.log('old crosses',await stored(old));
    assert.equal(await stored(old),best);
    assert.equal(await old.evaluate(()=>beat),2);
    await old.tap('#pause');
    assert.match(await old.innerText('#modal'),/记录已更新/);
    await old.tap('#cord');
    await old.tap('#go');
    assert.equal(await stored(old),best);
    const resumed=title;
    await resumed.tap('#resume');
    assert.deepEqual(await resumed.evaluate(()=>[beat,read(6),stepMode]),[3,7,true]);
    await resumed.tap('#pause');
    await resumed.tap('#cord');
    assert.equal(await stored(resumed),level);
    assert.equal(await resumed.evaluate(()=>read(14)),0);
    await resumed.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota')}});
    await resumed.tap('#cord');
    assert.match(await resumed.innerText('#modal'),/本机无法保存/);
    assert.equal(await stored(resumed),level);
    await resumed.tap('#go');
    assert.equal(await resumed.evaluate(()=>mode),'play');
    const idle=await open();
    await idle.tap('#remember');
    const future=JSON.stringify({...JSON.parse(level),version:2,beat:11});
    await old.evaluate(raw=>localStorage.setItem(saveKey,raw),future);
    await idle.waitForSelector('#remember:disabled');
    assert.equal(await idle.getAttribute('#remember','aria-pressed'),'false');
    assert.equal(await idle.locator('#resume').count(),0);
    await idle.tap('#go');await idle.tap('#use');await idle.tap('#go');
    assert.equal(await stored(idle),future);
    console.log('PASS stale page cannot overwrite the new route, direct lamp save and restore');
    await context.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        await run(browser,url);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
