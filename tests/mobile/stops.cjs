const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function run(browser,url,width,height,beat){
    const save=JSON.stringify({version:1,beat,heavy:1,style:2,rune:0,step:true});
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=(n=1)=>{while(n--)frame(t+=1000/30+.01)};
    });
    await page.goto(url);
    const title=await page.innerText('#resume');
    const shot=async label=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+beat+'-'+label+'.png'});
    };
    await shot('title');
    for(const selector of ['#remember','#resume']){
        const box=await page.locator(selector).boundingBox();
        assert(box.x>=0&&box.y>=0&&box.y+box.height<=height&&box.x+box.width<=width);
    }
    await page.tap('#resume');
    await shot('start');
    const data=await page.evaluate(()=>[read(8),read(9),beat,read(14),read(23),read(27),read(18),stepMode,$('hint').innerText]);
    const [x,y]=data;
    const quiet=beat===5||beat===10;
    assert.deepEqual(data.slice(2,8),[beat,0,quiet?0:2,1,2,true]);
    if(quiet){
        const [ax,ay]=beat===5?[227,76]:[160,68];
        assert(Math.hypot(x-ax,y-ay)<=31,'sent back to the entrance after '+beat);
        assert(await page.isDisabled('#use'));
        assert.equal(await page.evaluate(()=>localStorage.getItem(saveKey)),save);
        const dx=beat===5?244-x:229-x,dy=beat===5?134-y:111-y;
        const keys=dy>dx*2?['s']:dx>dy*2?['d']:['s','d'];
        for(const k of keys)await page.keyboard.down(k);
        await page.evaluate(()=>{for(let i=0;i<55&&!nearPoint();i++)walk()});
        for(const k of keys)await page.keyboard.up(k);
        assert(await page.isEnabled('#use'));
        await page.tap('#use');
        if(beat===10)await page.tap('#go');
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(saveKey)).beat),beat+1);
    }else assert.deepEqual([x,y],[88,104]);
    assert(title.includes(beat===5?'过桥':beat===10?'交谈':'战斗'));
    for(const tag of ['重刃','回刃','跃灯'])assert(title.includes(tag));
    console.log('PASS',width,beat,x,y,title);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[568,320]])for(const beat of [5,10,3,8])await run(browser,url,w,h,beat);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
