// Drive the served HTML. Storage injections only set up invalid/denied cases.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http');
const html=fs.readFileSync(process.argv[2]||'build/mobile/index.html');
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height) {
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let calls=[],now=0;
        window.requestAnimationFrame=f=>calls.push(f);
        window.run=n=>{
            for(let i=0;i<n;i++){
                const batch=calls;
                calls=[];
                now+=1000/30;
                for(const fn of batch)fn(now);
            }
        };
    });
    const open=async(target=url)=>{
        if(target==='reload')await page.reload();
        else await page.goto(target);
        await page.waitForSelector('#cleaver');
    };
    const tap=async id=>{
        const b=page.locator('#'+id),r=await b.boundingBox();
        assert(r&&r.y>=0&&r.y+r.height<=height+.5&&r.x>=0&&r.x+r.width<=width+.5,id);
        await b.tap({timeout:4000});
    };
    const hasStop=()=>page.locator('#resume').count();
    const stored=()=>page.evaluate(()=>localStorage.getItem(saveKey));
    const status=()=>page.evaluate(()=>[beat,read(27),read(6),read(18),read(14),read(1),read(3),
        read(7),read(11),held.size,stick,x,y,taps,keyboard]);
    const fresh=(beat,h,r,s)=>[beat,h,r,s,0,120,0,0,0,0,null,0,0,0,0];
    const cdp=await page.context().newCDPSession(page);
    const hold=async(id,dx=0)=>{
        const r=await page.locator('#'+id).boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
            {id:1,x:r.x+r.width*(.5+dx),y:r.y+r.height*.5}]});
    };
    const release=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await open();
    await tap('remember');await tap('cleaver');await tap('use');await tap('go');
    assert.equal(JSON.parse(await stored()).beat,1);
    await hold('pad',.3);
    await page.evaluate(()=>run(90));
    await release();await tap('use');
    const atGate=await stored();
    assert.equal(JSON.parse(atGate).beat,2);
    await hold('atk');await page.evaluate(()=>run(170));await release();
    assert.equal(await stored(),atGate);
    await tap('use');await tap('bolt');
    const after=await stored();
    assert.deepEqual(JSON.parse(after),{version:1,beat:3,heavy:1,style:0,rune:7});
    await hold('atk');await page.evaluate(()=>run(30));
    assert.equal(await stored(),after);
    await open('reload');await release();
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-resume.png'});
    await tap('trial');await tap('cord');await tap('go');
    await tap('throw');await page.evaluate(()=>run(30));
    await tap('pause');await tap('back');
    assert.equal(await stored(),after);
    await tap('resume');
    assert.equal(await page.evaluate(()=>stepMode),false);
    await page.evaluate(()=>run(120));
    assert.deepEqual(await status(),fresh(3,1,7,0));
    await tap('atk');await page.evaluate(()=>run(1100));
    assert.equal(await page.evaluate(()=>mode),'loss');
    await tap('go');
    assert.deepEqual(await status(),fresh(3,1,7,0));
    await tap('pause');await tap('cord');await tap('go');
    await tap('atk');await page.evaluate(()=>run(1100));await tap('go');
    const changed=await stored();
    assert.deepEqual(JSON.parse(changed),{...JSON.parse(after),step:true});
    await open('reload');await tap('resume');
    assert.equal(await page.evaluate(()=>stepMode),true);
    assert.deepEqual(await status(),fresh(3,1,7,0));
    await open('reload');await tap('go');await tap('use');await tap('go');
    assert.equal(await stored(),changed);
    await open(url+'?practice');assert.equal(await hasStop(),0);
    await tap('go');await tap('atk');await page.evaluate(()=>run(80));
    assert.equal(await stored(),changed);
    await open();
    await page.evaluate(()=>{
        for(const raw of ['{','null','[]','x'.repeat(999),...[
            {version:2},{step:'false'},{beat:9},{beat:'3'},{beat:1},{heavy:true},{style:1},{rune:-1}
        ].map(d=>JSON.stringify({...readStopFixture(),...d}))]){
            localStorage.setItem(saveKey,raw);
            if(readStop())throw Error('invalid stop accepted');
        }
        function readStopFixture(){return {version:1,beat:8,heavy:1,rune:7,style:0};}
    });
    await open('reload');assert.equal(await hasStop(),0);
    assert(await page.isDisabled('#remember'));
    const invalid=await stored();
    await tap('go');await tap('use');await tap('go');
    assert.equal(await stored(),invalid);
    // Quota denial on a verified empty slot is a separate failure mode.
    await page.evaluate(()=>localStorage.removeItem(saveKey));
    await open('reload');
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('quota');};});
    await tap('remember');await tap('go');await tap('use');await tap('go');
    assert.equal(await page.evaluate(()=>saveFailed&&beat===1),true);
    await tap('pause');assert.match(await page.locator('#modal').innerText(),/无法保存/);
    await tap('go');
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('denied');}}));
    await open('reload');assert.equal(await hasStop(),0);
    assert(await page.isDisabled('#remember'));
    assert.match(await page.innerText('#remember'),/不覆盖/);
    await tap('go');await tap('use');await tap('go');
    assert.equal(await page.evaluate(()=>mode==='play'&&!remember&&beat===1),true);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'opt in, reload during attack, idle, loss, fresh start, practice, invalid, quota, denied');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        for(const [w,h] of [[390,844],[844,390]])
            await check(browser,'http://127.0.0.1:'+server.address().port,w,h);
    }finally{server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
