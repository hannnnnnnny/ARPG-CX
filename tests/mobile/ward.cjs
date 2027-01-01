const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function fight(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:8,heavy:0,style:1,rune:0});
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=()=>frame(t+=1000/30+.01);
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const key=page.keyboard;
    const shot=async name=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'});
    };
    const begin=async()=>{
        await page.goto(url);
        await page.tap('#resume');
    };
    await begin();
    const tick=(n=1,stop=0)=>page.evaluate(([n,stop])=>{
        while(n--){walk();if(stop&&read(82)===stop)break}
        return [read(14),read(8),read(24),read(20),read(82),read(1),$('life').innerText,$('hint').innerText];
    },[n,stop]);
    await key.down('d');
    const wick=await tick(12);
    const turn=await tick(45,3);
    await key.up('d');
    if(width===320)await page.tap('#atk');
    else await key.press('Space');
    const guard=await tick();
    await shot('double');
    assert.match(await page.innerText('#ward'),/1.2s 后余 30/);
    await key.press('Escape');
    assert.equal((await tick(10))[0],guard[0]);
    await key.press('Escape');
    await key.down('a');
    const last=await tick(35);
    assert.match(await page.innerText('#ward'),/0.1s 后余 30/);
    const next=await tick();
    assert.equal(await page.evaluate(()=>read(90)),0);
    assert.doesNotMatch(await page.innerText('#ward'),/后余|击破/);
    await key.up('a');
    console.log(width,wick,turn,guard,last,next);
    assert(wick[2]>0&&guard[3]===1&&guard[2]>wick[2]);
    assert.equal(last[2],guard[2]);
    assert.equal(next[2],wick[2],'the older wick should still absorb after Break expires');
    await begin();
    await key.down('d');
    await tick(31);
    await key.up('d');
    for(const broken of [false,false,true]){
        const hit=await page.evaluate(()=>{
            for(let i=0;i<100;i++){walk();if(read(90)===8)break}
            return [read(90),!!read(91),read(1),read(24),read(92),$('ward').innerText];
        });
        assert.equal(hit[0],8);
        assert.equal(hit[1],broken);
        assert(broken?hit[2]<120&&!hit[3]:hit[2]===120&&hit[3]>0);
        assert(hit[4]>0);
        assert.equal(hit[5],broken?'盾已击破':'护盾吸收');
        await shot(broken?'broken':'absorbed');
    }
    await tick(8);
    assert(await page.isHidden('#ward'));
    assert.equal(await page.evaluate(()=>localStorage.getItem(saveKey)),save);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'independent expiry, pause, two blocks and shield break');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        await fight(browser,url,844,390);
        await fight(browser,url,320,568);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
