// Exercise the shipped page, moving only via real Chromium touch events.
// A controlled rAF clock also lets us read the framebuffer on a cast tick.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname,'../../build/mobile');
async function run(browser,url,width,height,weapon,pick,reduce) {
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        reducedMotion:reduce?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>{
        let queue=[], now=.01;
        window.requestAnimationFrame=f=>queue.push(f);
        window.step=(dt=96)=>{
            const batch=queue;
            queue=[];
            now+=dt;
            for(const f of batch)f(now);
        };
        window.notes=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args) {
            notes.push([Object.keys(bank).find(k=>bank[k]===this.buffer),beat,read(14)]);
            return start.apply(this,args);
        };
    });
    await page.goto(url);
    const tap=async id=>{
        const target=page.locator('#'+id);
        await target.waitFor({state:'visible'});
        const r=await target.boundingBox();
        assert(r.x>=0 && r.y>=0 && r.x+r.width<=width+.5 && r.y+r.height<=height+.5,id);
        await target.tap();
    };
    const cdp=await page.context().newCDPSession(page);
    const down=async(id,dx=0,dy=0)=>{
        const r=await page.locator('#'+id).boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
            touchPoints:[{x:r.x+r.width*(.5+.32*dx),y:r.y+r.height*(.5+.32*dy),id:1}]});
        await page.waitForFunction(id=>id==='pad'?stick!==null:held.size>0,id,{polling:10});
    };
    const up=async()=>{
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(()=>stick===null&&!held.size,null,{polling:10});
    };
    const state=()=>page.evaluate(()=>[mode,beat,read(27),read(8),read(9),read(0)]);
    async function use(stage,dialog=false) {
        assert.deepEqual((await state()).slice(0,2),['play',stage]);
        const [dx,dy,d]=await page.evaluate(()=>{
            const [x,y]=current().point,dx=x-read(8),dy=y-read(9);
            return [dx,dy,Math.hypot(dx,dy)];
        });
        if(d>31){
            assert(await page.locator('#use').isDisabled());
            await down('pad',dx/d,dy/d);
            const near=await page.evaluate(()=>{
                for(let i=0;i<80&&!nearPoint();i++)window.step();
                return [nearPoint(),read(8),read(9),read(0)];
            });
            await up();
            assert(near[0],JSON.stringify([stage,near]));
        }
        await tap('use');
        if(dialog){
            assert.equal((await state())[0],'talk');
            await tap('go');
        }
    }
    async function fight(stage) {
        assert.deepEqual((await state()).slice(0,2),['play',stage]);
        const place=await page.evaluate(()=>{
            const stage=document.getElementById('stage');
            const visible=[...stage.children].filter(el=>getComputedStyle(el).opacity==='1');
            return visible.filter(img=>img.naturalWidth>0).map(img=>img.id);
        });
        assert.deepEqual(place,[({2:'road',3:'wharf',6:'bridge',8:'tower'})[stage]]);
        if(process.env.SHOTS&&pick==='plain')
            await page.screenshot({path:path.join(process.env.SHOTS,width+'-'+place[0]+'-arrival.png')});
        if(stage===3&&pick==='breaker'){
            // Swing into empty space, then interrupt a committed warning.
            await tap('atk');
            const warning=await page.evaluate(()=>{
                for(let i=0;i<100&&!read(16);i++)window.step();
                paint();
                return [read(16),read(29),canvas.toDataURL().split(',')[1]];
            });
            assert(warning[0]>0&&!warning[1]);
            if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,width+'-tell.png'),Buffer.from(warning[2],'base64'));
        }
        await down('atk');
        const steer=(stage===3&&pick==='bolt')||(stage===8&&pick==='plain');
        if(steer){
            // Add a second finger after first contact, while still attacking.
            await page.evaluate(stage=>{
                for(let i=0;i<320;i++){
                    if(stage===3&&read(29))break;
                    if(stage===8&&read(3)===1){
                        const s=new Float32Array(w.memory.buffer,w.frame(256));
                        if(s[19]<=.24)break;
                    }
                    window.step(1000/30);
                }
            },stage);
            const a=await page.locator('#atk').boundingBox(),b=await page.locator('#pad').boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
                {id:1,x:a.x+a.width/2,y:a.y+a.height/2},
                {id:2,x:b.x+b.width*.60,y:b.y+b.height/2}]});
            await page.waitForFunction(()=>stick!==null&&x>0&&held.size===1,null,{polling:10});
        }
        const trace=await page.evaluate(steer=>{
            const cues={};
            let miss=false,hit=false,defeats=0;
            let previous=read(3);
            if(previous===1&&steer){
                // The late steering sample intentionally starts after the first KO.
                defeats=1;
                hit=notes.some(a=>a[1]===beat&&(a[0]==='impact'||a[0]==='crush'));
            }
            for(let i=0;i<190&&mode==='play';i++){
                const before=beat;
                window.step();
                const end=beat!==before||earnedPath();
                if(mode!=='play')continue;
                const s=new Float32Array(w.memory.buffer,w.frame(256));
                let bolts=0,ice=0,frozen=0,warn=0,flight=0,fallen=0;
                for(let j=16;s[j];j+=16){
                    if(s[j]===10)fallen++;
                    if(s[j]===4)flight=Math.hypot(s[j+1]-s[1],s[j+2]-s[2]);
                    if(s[j]===6)bolts++;
                    if(s[j]===7)ice++;
                    if(s[j]<=3){if(s[j+7])frozen++;if(s[j+4])warn++;}
                }
                const save=k=>{
                    if(!cues[k]){
                        paint();
                        cues[k]=[read(14),canvas.toDataURL().split(',')[1]];
                    }
                };
                const events=notes.filter(a=>a[1]===before&&a[2]===read(14)).map(a=>a[0]);
                if(!read(29)&&read(11)&&!read(7)&&!bolts&&!ice){
                    miss=true;
                    if(events.some(k=>['impact','crush','ice','thunder','break','blade'].includes(k)))
                        throw Error('false contact');
                }
                if(read(29)&&events.some(n=>n==='impact'||n==='crush'))hit=true;
                const dropped=read(3)-previous;
                if(dropped){
                    if(fallen<dropped||events.filter(e=>e==='fallen').length!==1)
                        throw Error('missing or duplicated KO feedback '+JSON.stringify([before,dropped,fallen,events]));
                    save('ko'+dropped);
                    defeats+=dropped;
                }
                previous=read(3);
                if(before===2&&read(35))save(read(35)===1?'spin':'sweep');
                if(bolts)save('bolt'+bolts);
                if(ice&&frozen)save('frost');
                if(read(25))save(read(24)?'shield':'break');
                if(read(26)&&flight>21)save(read(26)===1?'out':'back');
                if(warn)save('warning');
                if(end)break;
            }
            const movement=[read(8)];
            if(steer){
                for(let i=0;i<8;i++){
                    const tick=read(14);
                    window.step(1000/30);
                    if(stick===null||read(14)<=tick)throw Error('lost held movement at clear '+JSON.stringify([stick,read(14),tick,beat,mode]));
                    movement.push(read(8));
                }
                if(movement.at(-1)<=movement[0]+5)throw Error('stalled '+movement);
            }
            return {cues,miss,hit,mode,beat,defeats,movement,gl:canvas.getContext('webgl').getError()};
        },steer);
        await up();
        const seen=Object.keys(trace.cues);
        for(const k of seen) {
            const [tick,img]=trace.cues[k];
            if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,[width,weapon,pick,stage,k].join('-')+'.png'),Buffer.from(img,'base64'));
            assert(img.length>3000&&tick>0);
        }
        console.log(width,weapon,pick,stage,trace.mode,trace.beat,seen.join(','));
        assert.equal(trace.gl,0);
        assert(trace.hit);
        assert.equal(trace.defeats,stage===2?1:2);
        if(steer)console.log('held through clear',trace.movement);
        if(stage===2){
            assert(trace.miss&&seen.includes(weapon==='go'?'spin':'sweep'));
            assert.equal(trace.mode,'play');
            // A held attack may end above the new button. Require a fresh tap.
            assert.equal(await page.locator('#use').innerText(),'选战法');
            await tap('use');
            assert.equal((await state())[0],'choice');
            await tap(pick);
        }else assert.equal(trace.beat,stage+1);
        return seen;
    }
    if(pick==='plain')await tap('remember');
    await tap(weapon);
    assert.equal((await state())[2],Number(weapon==='cleaver'));
    await use(0,true);
    await tap('pause');
    assert.equal((await state())[0],'pause');
    await tap('go');
    await use(1);
    await fight(2);
    if(pick==='bolt'&&width===390){
        await tap('atk');
        const loss=await page.evaluate(()=>{
            for(let i=0;i<400&&mode==='play';i++)window.step();
            return [mode,beat,read(6)];
        });
        assert.deepEqual(loss,['loss',3,7]);
        await tap('go');
        assert.deepEqual(await page.evaluate(()=>[mode,beat,read(6),read(1),read(14)]),['play',3,7,120,0]);
        console.log('defeat + same path retry PASS');
    }
    const cues=await fight(3);
    await use(4,true);
    await use(5);
    cues.push(...await fight(6));
    await use(7);
    if(pick==='plain'){
        await page.reload();
        await tap('resume');
        assert.deepEqual(await page.evaluate(()=>[beat,read(27),read(6),read(18),read(14)]),
            [8,Number(weapon==='cleaver'),0,0,0]);
        if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,width+'-tower.png')});
        await down('pad',1);
        await page.evaluate(()=>{for(let i=0;i<18&&!read(43);i++)window.step(1000/30);});
        await up();
        assert.equal(await page.evaluate(()=>read(24)>0&&read(43)===1),true);
    }
    cues.push(...await fight(8));
    if(pick==='plain')assert.equal(await page.evaluate(()=>read(43)),1);
    await use(9);
    await use(10,true);
    await use(11);
    if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,width+'-win.png')});
    assert.equal((await state())[0],'win');
    const [audio,sounds,storage]=await page.evaluate(()=>[ac.state,[...new Set(notes.map(a=>a[0]))],localStorage.length]);
    assert.equal(audio,'running');
    if(pick!=='plain')assert(sounds.includes(({bolt:'thunder',frost:'ice',breaker:'break',blade:'blade'})[pick]));
    for(const k of ({bolt:['bolt2'],frost:['frost'],breaker:['shield','break'],blade:['out','back'],plain:[]})[pick])
        assert(cues.includes(k),k);
    assert.equal(storage,pick==='plain'?1:0);
    if(pick==='plain')assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem(saveKey))).beat,11);
    assert(sounds.includes('hearth'));
    if(pick==='breaker')assert(sounds.includes('guard'));
    await tap('go');
    assert.deepEqual((await state()).slice(0,3),['play',0,Number(weapon==='cleaver')]);
    assert.deepEqual(errors,[]);
    console.log('home + replay PASS',width,weapon,pick,audio,sounds);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    const html = fs.readFileSync(path.join(dir,'index.html'));
    const server = require('node:http').createServer((req,res)=>{
        res.setHeader('content-type','text/html; charset=utf-8');
        res.end(html);
    });
    try {
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[390,844],[844,390]]){
            for(const [i,pick] of ['bolt','frost','breaker','blade','plain'].entries()){
                if(process.env.PICK&&!process.env.PICK.split(',').includes(pick))continue;
                await run(browser,url,w,h,(i+(w===390?0:1))%2?'cleaver':'go',pick,w===844&&pick==='frost');
            }
        }
    } finally { server.close(); await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
