const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function fight(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:8,heavy:0,style:0,rune:0});
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=()=>frame(t+=1000/30+.01);
    });
    const key=page.keyboard;
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const tick=(n=1)=>page.evaluate(n=>{
        while(n--)walk();
        return [read(42),read(8),read(9),read(64),read(65),read(77),read(76),read(1),$('hint').innerText];
    },n);
    for(const kind of ['late','ready','side','away','outside','linked']){
        await page.goto(url);
        await page.tap('#resume');
        await key.down('Space');
        await page.evaluate(()=>{for(let i=0;i<480&&!read(63)&&beat===8;i++)walk()});
        await key.up('Space');
        const first=await tick(0);
        assert.equal(first[0],27);
        if(kind==='side'||kind==='away'){
            await key.down(kind==='side'?'s':'a');
            await tick(17);
            await key.up(kind==='side'?'s':'a');
        }
        if(kind==='outside'){
            await key.down('j');await key.press('e');await tick(6);await key.up('j');
        }
        if(kind==='linked'){await key.press('e');await tick(1)}
        if(kind==='late')await tick(25);
        if(kind==='ready')await tick(24);
        const before=await tick(0);
        const canInterrupt=kind==='ready'||kind==='linked';
        assert.equal(await page.evaluate(()=>$('pulse').classList.contains('counter')),canInterrupt);
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+kind+'.png'});
        if(kind!=='side'){
            if(width===320)await page.tap('#pulse');
            else await key.press('r');
        }
        const result=await tick(Math.min(before[0],5));
        console.log(kind,before[0],before[8],result[5],result[6],result[7]);
        assert(!await page.evaluate(()=>$('pulse').classList.contains('counter')));
        if(canInterrupt){
            assert.match(before[8],kind==='ready'?/震断/:/收索/);
            assert(result[6]>0&&!result[5]&&result[7]===120);
        }else{
            assert.doesNotMatch(before[8],/打断/);
            if(kind==='late')assert(result[5]&&result[7]<120);
            if(kind==='side')assert.match(before[8],/已离开/);
            if(kind==='away'||kind==='outside')assert(!result[6]&&result[0]>0);
        }
    }
    assert.deepEqual(errors,[]);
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
