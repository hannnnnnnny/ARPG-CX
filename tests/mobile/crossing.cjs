const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function run(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:5,heavy:0,style:0,rune:0});
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:width===320?'reduce':'no-preference',
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    await page.addInitScript(()=>{
        const gl=WebGLRenderingContext.prototype,upload=gl.bufferSubData;
        gl.bufferSubData=function(target,offset,data,...rest){
            // Sample submitted geometry for the open flap, deck rivets,
            // steps, route marks, lit lanterns and waiting braziers.
            const tags=[0xca885d,0x9a6948,0x768092,0xffe3a5,0xfffbd0,0xf0bd70];
            const counts=tags.map(()=>0);
            for(let i=3;i<data.length;i+=6){
                const rgb=(Math.round(data[i]*255)<<16)|(Math.round(data[i+1]*255)<<8)|Math.round(data[i+2]*255);
                const k=tags.indexOf(rgb);
                if(k>=0)counts[k]++;
            }
            window.tags=counts;
            return upload.call(this,target,offset,data,...rest);
        };
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=(n=1)=>{while(n--)frame(t+=1000/30+.01)};
    });
    await page.goto(url);
    const shot=async label=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+label+'.png'});
        const state=await page.evaluate(()=>[beat,read(8),read(9),$('hint').innerText,...window.tags]);
        console.log(width,label,state);
        return state.slice(4).map(n=>n>0);
    };
    await page.tap('#resume');
    const wharf=await shot('wharf');
    const approach=async(keys,verb)=>{
        assert(await page.isDisabled('#use'));
        for(const k of keys)await page.keyboard.down(k);
        await page.evaluate(()=>{for(let i=0;i<120&&!nearPoint();i++)walk()});
        for(const k of keys)await page.keyboard.up(k);
        await page.evaluate(()=>walk(3));
        assert.equal(await page.innerText('#use'),verb);
        assert(await page.isEnabled('#use'));
        const ready=await shot(verb);
        await page.tap('#use');
        return ready;
    };
    const planks=await approach(['d','s'],'过桥');
    const combat=await shot('bridge');
    await page.keyboard.down('Space');
    await page.evaluate(()=>{for(let i=0;i<300&&beat===6;i++)walk()});
    await page.keyboard.up('Space');
    await page.evaluate(()=>walk(12));
    const bridge=await shot('stairs');
    const steps=await approach(['a'],'登塔');
    const tower=await shot('tower');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(saveKey)).beat),8);
    assert.deepEqual(wharf,[true,true,false,true,false,false]);
    assert.deepEqual(planks,[true,true,false,false,true,false]);
    assert.deepEqual(bridge,[false,false,true,true,false,true]);
    assert.deepEqual(steps,[false,false,true,false,false,false]);
    for(const state of [combat,tower])assert.deepEqual(state,[false,false,false,false,false,false]);
    console.log('PASS',width,'wharf, crossing, bridge fight and manual ascent');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[568,320]])await run(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
