// Use only the named return checkpoint. Approach and confirm with player inputs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function finish(browser,url,width,height){
    const save=JSON.stringify({version:1,beat:11,heavy:+(width>height),style:1,rune:0});
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        reducedMotion:width===568?'reduce':'no-preference',
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        // Each serving has one green garnish diamond (two triangles).
        // Observe the actual frame submitted before and after the reply.
        const gl=WebGLRenderingContext.prototype,upload=gl.bufferSubData;
        gl.bufferSubData=function(target,offset,data,...rest){
            let garnish=0;
            for(let i=3;i<data.length;i+=6)if(Math.round(data[i]*255)===126&&
                Math.round(data[i+1]*255)===150&&Math.round(data[i+2]*255)===58)garnish++;
            window.bowls=garnish/6;
            return upload.call(this,target,offset,data,...rest);
        };
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=()=>frame(t+=1000/30+.01);
    });
    await page.goto(url);
    await page.tap('#resume');
    const shot=async name=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'});
    };
    await shot('return');
    assert(await page.isDisabled('#use'),'cannot sit at the door');
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(()=>mode),'play');
    await page.keyboard.down('d');
    assert(await page.evaluate(()=>{
        for(let i=0;i<50&&!nearPoint();i++)walk();
        return nearPoint()&&mode==='play';
    }));
    await page.keyboard.up('d');
    await page.evaluate(()=>{for(let i=0;i<20;i++)walk()});
    assert.equal(await page.innerText('#use'),'围坐');
    assert.equal(await page.evaluate(()=>bowls),2);
    await shot('arrive');
    await page.tap('#use');
    await shot('supper');
    assert.equal(await page.evaluate(()=>bowls),3);
    const panel=await page.locator('#modal').boundingBox();
    assert(width>height?panel.x>=width*.49:panel.y>height*.46);
    for(const id of ['#go','#swap','#leave']){
        const r=await page.locator(id).boundingBox();
        assert(r.y>=0&&r.y+r.height<=height&&r.x>=0&&r.x+r.width<=width);
    }
    assert.deepEqual(await page.evaluate(()=>[mode,beat,localStorage.getItem(saveKey),
        canvas.getContext('webgl').getError()]),['win',11,save,0]);
    assert.match(await page.innerText('#modal'),/第三只碗/);
    if(width===568){
        await page.tap('#leave');
        assert.deepEqual(await page.evaluate(()=>[mode,localStorage.getItem(saveKey)]),['start',save]);
        await page.tap('#resume');
        await page.keyboard.down('d');
        await page.evaluate(()=>{for(let i=0;i<50&&!nearPoint();i++)walk()});
        await page.keyboard.up('d');
        await page.tap('#use');
    }
    await page.tap('#go');
    assert.deepEqual(await page.evaluate(()=>[mode,beat,read(27),localStorage.getItem(saveKey)]),
        ['play',0,+(width>height),save]);
    assert.equal(await page.evaluate(()=>bowls),0);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'approach, supper, replay and original save');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[568,320],[390,844],[844,390]])await finish(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
