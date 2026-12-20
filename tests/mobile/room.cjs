// WebGL presentation fixtures and real touch paths on the self-contained HTML.
const { chromium }=require('playwright');
const assert=require('node:assert/strict'), http=require('node:http');
const fs=require('node:fs'), path=require('node:path');
const dir=path.resolve(__dirname,'../../build/mobile');
async function play(browser,url,width,height,silent) {
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(noAudio=>{
        if(noAudio) {window.AudioContext=undefined;window.webkitAudioContext=undefined;}
        let pending=[], time=.01;
        window.requestAnimationFrame=f=>pending.push(f);
        window.step=(n,dt=1000/30)=>{
            for(let j=0;j<n;j++){
                const queue=pending;
                pending=[];
                time+=dt;
                for(const f of queue)f(time);
            }
            return [mode,read(27),read(29),read(14),read(3)];
        };
    },silent);
    await page.goto(url+'?practice');
    const tap=id=>page.locator('#'+id).tap({timeout:6000});
    const step=(n,dt)=>page.evaluate(([n,dt])=>window.step(n,dt),[n,dt]);
    const cdp=await page.context().newCDPSession(page);
    const down=async press=>{
        const r=press && await page.locator('#atk').boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:press?'touchStart':'touchEnd',
            touchPoints:press?[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]:[]});
        await page.waitForFunction(on=>held.size===Number(on),press,{polling:10});
    };
    await tap('cleaver');
    assert.deepEqual(await step(2),['play',1,0,0,0]);
    const depth=await page.evaluate(()=>{
        const gl=canvas.getContext('webgl'), W=canvas.width,H=canvas.height;
        // Draw real foe meshes on a detached copy of the initial scene.
        // Reversing the submission order should not reverse occlusion.
        const actors=new Float32Array(w.memory.buffer,w.frame(256),32).slice();
        const a=actors.slice(16), b=a.slice();
        a[1]=160;a[2]=102;b[1]=161;b[2]=110;b[0]=3;
        function draw(first,second){
            const scene=new Float32Array(64);
            scene.set(actors.slice(0,16));scene.set(first,16);
            if(second)scene.set(second,32);
            room.render(scene,1,true);
            const pixels=new Uint8Array(W*H*4);
            gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            return pixels;
        }
        const back=draw(a),front=draw(b),pair=draw(a,b),reversed=draw(b,a);
        let diff=0,blocked=0;
        const empty=draw(new Float32Array(16));
        for(let i=0;i<pair.length;i+=4){
            if(pair[i]!==reversed[i])diff++;
            if(front[i]!==empty[i]&&back[i]!==empty[i]&&front[i]!==back[i]&&pair[i]===front[i])blocked++;
        }
        paint();
        return [gl.getParameter(gl.DEPTH_BITS),diff,blocked,gl.getError()];
    });
    console.log(width,'depth bits, order differences, foreground coverage, GL error',depth);
    assert(depth[0]>=16&&depth[1]<10&&depth[2]>8&&!depth[3]);
    await page.evaluate(()=>{
        window.notes=[];
        if(!window.AudioContext)return;
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
            notes.push([Object.keys(bank).find(k=>bank[k]===this.buffer),read(14)]);
            return start.apply(this,args);
        };
    });
    await down(true);
    const hits=await page.evaluate(()=>{
        const list=[];
        let last=0;
        for(let i=0;i<140&&mode==='play';i++){
            const range=read(15)-read(8);
            window.step(1);
            if(read(29)!==last){
                last=read(29);
                list.push([read(14),range,read(11)]);
                if(last===1)window.shot=canvas.toDataURL();
            }
        }
        return list;
    });
    assert(hits.length>=3 && hits[0][1]>38 && hits[0][1]<=48);
    assert(hits.every(([t,d,pose],i)=>pose===10&&(!i||t-hits[i-1][0]===13)));
    if(!silent)assert.deepEqual(await page.evaluate(()=>notes.filter(a=>a[0]==='crush').map(a=>a[1])),hits.map(a=>a[0]));
    fs.writeFileSync(path.join(dir,width+'-heavy.png'),Buffer.from((await page.evaluate(()=>shot)).split(',')[1],'base64'));
    await down(false);
    await tap('plain');
    await down(true);
    const win=await step(170,95);
    await down(false);
    assert(win[0]==='win'&&win[4]===5);
    await tap('go');
    assert.deepEqual(await step(1),['play',1,0,0,0]);
    await page.setViewportSize({width:height,height:width});
    await page.waitForTimeout(100);
    assert(await page.evaluate(()=>Math.abs(canvas.width-canvas.clientWidth)<2));
    await tap('atk');
    assert.equal((await step(350,95))[0],'loss');
    await tap('swap');
    assert.deepEqual(await step(1),['play',0,0,0,0]);
    await down(true);
    const dual=await page.evaluate(()=>{
        const out=[];
        while(read(14)<85&&out.length<3){
            window.step(1);
            if(read(29)>out.length)out.push([read(14),read(28)]);
        }
        return out;
    });
    await down(false);
    assert.deepEqual(dual,[[62,1],[68,0],[74,1]]);
    assert.equal((await step(15))[2],3);
    console.log(width,'cleaver',hits,'win, retry, resize, loss, switch, twins',dual,'no audio',silent);
    assert.deepEqual(errors,[]);
    await page.close();
}
(async()=>{
    const html=fs.readFileSync(path.join(dir,'index.html'));
    const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(html);});
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        const url='http://127.0.0.1:'+server.address().port;
        const p=await browser.newPage();
        await p.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
        await p.goto(url+'?practice');
        assert.match(await p.locator('#modal').innerText(),/WebGL/);
        assert.equal(await p.locator('#go').count(),0);
        await p.close();
        await play(browser,url,390,844,false);
        await play(browser,url,844,390,true);
    }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
