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
        reducedMotion:width===320?'reduce':'no-preference',
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:save}]}]}});
    await page.addInitScript(()=>{
        const gl=WebGLRenderingContext.prototype,upload=gl.bufferSubData;
        gl.bufferSubData=function(target,offset,data,...rest){
            let marks=0;
            for(let i=3;i<data.length;i+=6)if(Math.round(data[i]*255)===255&&
                Math.round(data[i+1]*255)===241&&Math.round(data[i+2]*255)===203)marks++;
            window.arcs=marks/(2*7*6);
            return upload.call(this,target,offset,data,...rest);
        };
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.walk=()=>frame(t+=1000/30+.01);
    });
    const key=page.keyboard;
    const tick=(n=1)=>page.evaluate(n=>{
        while(n--)walk();
        return {x:read(8),y:read(9),guard:read(42),lane:read(63),shield:read(24),wick:read(36),hint:$('hint').innerText,
                life:read(1),threat:read(94),marks:window.arcs};
    },n);
    const move=async(dir,n)=>{
        await key.down(dir);
        const state=await tick(n);
        await key.up(dir);
        return state;
    };
    await page.goto(url);
    await page.tap('#resume');
    const shot=async name=>{
        if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+width+'-'+name+'.png'});
    };
    const bearings=[];
    for (const [dir,n] of [['w',15],['d',23],['s',15],['s',12],['a',23],['w',12]]){
        const state=await move(dir,n);
        assert.equal(state.wick,11);
        bearings.push(state.hint.match(/向(.+?)踏入/)?.[1]);
    }
    const pickup=await move('d',15);
    assert.equal(pickup.wick,0);
    assert(pickup.shield>0);
    await page.evaluate(()=>{for(let i=0;i<240&&!read(94);i++)walk()});
    const sabre=await tick(0);
    await shot('sabre');
    await page.evaluate(()=>{for(let i=0;i<240&&!read(42);i++)walk()});
    const inside=await tick(0);
    const clear=await move('a',12);
    await shot('clear');
    const back=await move('d',12);
    await shot('double');
    const out=await move('a',12);
    const landed=await tick(out.guard);
    console.log(width,bearings,sabre,inside,clear,back,out,landed);
    assert.equal(sabre.threat,1);
    assert.match(sabre.hint,/走出小红圈/);
    assert.equal(back.threat,3);
    assert.match(back.hint,/双圈重叠/);
    for(const state of [sabre,inside,clear,back,out,landed])
        assert.equal(state.marks,(state.threat&1)+(state.threat>>1));
    assert.deepEqual(bearings,['右下','左下','左','左上','右上','右']);
    for(const state of [inside,back]){
        assert(state.guard&&!state.lane);
        assert(state.threat&2);
        assert.match(state.hint,/走出大红圈/);
    }
    for(const state of [clear,out]){
        assert(state.guard&&!state.lane);
        assert(!(state.threat&2));
        assert.match(state.hint,/已离开大红圈/);
    }
    assert.equal(landed.life,out.life);
    assert.equal(landed.guard,0);
    assert.equal(landed.threat&2,0);
    assert.equal(await page.evaluate(()=>localStorage.getItem(saveKey)),save);
    console.log('PASS',width,'wick bearing, pickup, circle exit, re-entry, safe landing');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        await fight(browser,url,844,390);await fight(browser,url,320,568);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
