// Use Chromium touch and keyboard events and a synthetic standard gamepad.
// A controlled rAF clock also lets us read the framebuffer on a cast tick.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname,'../../build/mobile');
async function run(browser,url,width,height,leap) {
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        reducedMotion:leap?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>{
        let queue=[], now=.01;
        window.requestAnimationFrame=f=>queue.push(f);
        window.step=(dt=1000/30+1e-6)=>{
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
    const shot=name=>process.env.SHOTS && page.screenshot({path:path.join(process.env.SHOTS,width+'-'+name+'.png')});
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
    const center=async (key,id)=>{
        const r=await page.locator('#'+key).boundingBox();
        return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    };
    const tick=(n=1)=>page.evaluate(n=>{
        while(n-->0)window.step();
        return {mode,beat,stepMode,t:read(14),hp:read(1),x:read(8),enemy:read(15),kills:read(3),
            lift:read(50),life:read(51),wind:read(52),after:read(53),count:read(58),travel:read(59),
            aim:read(45),angle:read(46),captured:read(47),attack:read(11),roll:read(12),lane:read(63)};
    },n);
    await page.waitForSelector('#trial');
    const existing=JSON.stringify({version:1,beat:8,rune:7,style:0,heavy:0});
    await page.evaluate(s=>localStorage.setItem(saveKey,s),existing);
    await shot('title');
    await tap('trial');
    if(leap)await tap('cord');
    await shot('loadout');
    await tap(leap?'cleaver':'go');
    if(process.env.MOTION){
        await require('./motion.cjs')({page,width,heavy:leap,center,touch,tick,tap,shot});
        assert.deepEqual(errors,[]);
        await page.close();
        return;
    }
    const start=await tick(6);
    assert.equal(start.t,0);
    assert.equal(start.stepMode,leap);
    await shot('ready');
    await tap('throw');
    const cast=await tick();
    assert.equal(cast.t,1);
    assert.equal(cast.lift,3);
    await tap('pulse');
    assert.equal((await tick(2)).after,0);
    const landed=await tick();
    assert.equal(landed.wind,2);
    assert(landed.count>0);
    await shot('anchor');
    const contact=await tick(2);
    assert.equal(contact.after,7);
    assert(contact.count>0);
    assert.equal(contact.travel,4);
    const finish=await tick(4);
    console.log(width,'lamp',landed.t,'pulse',contact.t,'hero and target',start.x,start.enemy,'=>',finish.x,finish.enemy);
    if(leap)assert(finish.x>start.x+65 && finish.enemy>start.x+60);
    else assert(finish.x===start.x && finish.enemy<start.x+32);
    const audio=await page.evaluate(()=>notes.filter(([k])=>k==='guard'));
    for(const time of [landed.t,contact.t])assert(audio.some(a=>a[2]===time),JSON.stringify(audio));
    const atk=await center('atk',1);
    await touch('Start',atk);
    const result=await page.evaluate(()=>{
        let lane=0;
        for(let i=0;i<500&&beat===8&&mode==='play';i++){
            window.step();
            if(read(63)){lane=read(42);break;}
        }
        return {lane,beat,mode};
    });
    assert.equal(result.lane,27);
    await shot('lane');
    await touch('End');
    await tick(26);
    assert.equal(await page.evaluate(()=>read(42)),1);
    assert(!await page.evaluate(()=>notes.some(a=>a[0]==='fault')));
    const laneOutcome=()=>page.evaluate(()=>[read(39),read(76),read(77),read(14),
        notes.filter(a=>a[2]===read(14)).map(a=>a[0])]);
    await tick();
    const outcome=await laneOutcome();
    console.log(width,'lane',outcome);
    assert.deepEqual(outcome.slice(0,3),[7,0,1]);
    assert(outcome[4].includes('fault'));
    await shot('fracture');
    await touch('Start',atk);
    const won=await page.evaluate(()=>{
        for(let i=0;i<500&&beat===8&&mode==='play';i++)window.step();
        const end=read(14);
        window.step();
        return {end,beat,mode,held:held.size,next:read(14),phase:read(71)};
    });
    console.log(width,result,won);
    assert.equal(won.beat,9);
    assert.equal(won.next,won.end+1);
    assert.equal(won.held,1);
    await shot('collapse');
    await tick(45); // A player may keep moving or read the exit prompt.
    await touch('End');
    await tap('use');
    assert.equal((await tick()).mode,'win');
    const report=()=>page.locator('#modal p').innerText();
    assert.match(await report(),/裂地命中你/);
    assert((await report()).includes((won.end/30).toFixed(1)+' 秒'));
    await shot('result');
    assert.equal(await page.locator('#wide').count(),1);
    assert.equal(landed.count,1);
    assert.equal(await page.evaluate(()=>read(74)),1);
    await tap('go');
    await touch('Start',atk);
    assert.equal(await page.evaluate(()=>{
        for(let i=0;i<500&&beat===8&&!read(63);i++)window.step();
        return read(42);
    }),27);
    await touch('End');
    await tap('throw');
    await tick();
    await tap('pulse');
    await tick(5);
    const opening=await laneOutcome();
    console.log(width,'interruption',opening);
    assert.deepEqual(opening.slice(0,3),[0,18,0]);
    assert(!opening[4].includes('fault'));
    assert.equal(opening[4].filter(k=>k==='guard').length,1);
    await shot('opening');
    await touch('Start',atk);
    await page.evaluate(()=>{for(let i=0;i<500&&beat===8;i++)window.step(90);});
    await touch('End');
    await tap('use');
    assert.match(await report(),/打断裂地/);
    await shot('interrupted');
    await tap('wide');
    const clean=async()=>assert.deepEqual(await page.evaluate(()=>[trialLane,trialFinish]),['',0]);
    await clean();
    assert.equal(await page.evaluate(()=>read(75)),1);
    await tap('throw');
    const wide=await tick(4);
    assert.equal(await page.evaluate(()=>read(60)),50);
    assert.equal(wide.count,2);
    await shot('wide');
    await tap('pulse');
    assert.equal((await tick(3)).count,2);
    const fall=()=>page.evaluate(()=>{
        for(let i=0;i<500&&mode==='play';i++)window.step(96);
        return mode;
    });
    assert.equal(await fall(),'loss');
    assert.equal(await page.locator('#wide').count(),0);
    assert.equal(await page.evaluate(()=>read(74)),0);
    await tap('go');
    assert.equal(await page.evaluate(()=>read(75)),1);
    await clean();
    assert.deepEqual(await tick(),start);
    await touch('Start',atk);
    assert.equal(await page.evaluate(()=>{
        for(let i=0;i<500&&beat===8&&mode==='play';i++)window.step(96);
        return beat;
    }),9);
    await touch('End');
    await tap('use');
    console.log(width,'reward 36 -> 50, targets',landed.count,'->',wide.count,'wide loss and retry PASS');
    await tap('go');
    assert.equal(await page.evaluate(()=>read(75)),0);
    const retry=await tick();
    assert.deepEqual(retry,start);
    await tap('atk');
    assert.equal(await fall(),'loss');
    assert.equal(await page.locator('#wide').count(),0);
    await tap('go');
    assert.deepEqual(await tick(),start);
    console.log(width,'win, defeat and clean retry PASS');
    const pad=await center('pad',2),steer={...pad,x:pad.x+33},left={...atk,x:atk.x-40};
    await touch('Start',atk,pad);
    await touch('Move',left,steer);
    const opposite=await tick();
    assert.equal(opposite.t,1);
    assert(opposite.x>start.x && opposite.aim && Math.abs(opposite.captured)===32);
    const guide=()=>page.locator('#atk').getAttribute('data-direction');
    assert.equal(await guide(),'manual');
    await shot('aim');
    await touch('Start',left,steer,await center('roll',3));
    assert((await tick()).roll>0);
    await touch('Cancel');
    assert.equal(await guide(),null);
    const released=await tick(11);
    assert(!released.aim&&!released.attack);
    assert.equal(released.x,(await tick()).x);
    await page.keyboard.down('a');
    await page.keyboard.down('l');
    await page.keyboard.press('e');
    const keys=await tick();
    assert(keys.aim&&keys.angle===0&&keys.x<released.x&&keys.lift===3);
    await page.keyboard.up('a');
    await page.keyboard.up('l');
    // A deliberate drag released within one tick retains one directed swing,
    // but the next update no longer aims or repeats it.
    await tick(15);
    await touch('Start',atk);
    await touch('Move',left);
    await touch('End');
    assert.equal(await guide(),null);
    assert.equal(Math.abs((await tick()).captured),32);
    assert(!(await tick()).aim);
    await touch('Start',atk,pad);
    await touch('Move',left,steer);
    assert((await tick()).aim);
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(()=>!pointerAim,null,{polling:15});
    assert.equal(await guide(),null);
    assert(!(await tick()).aim);
    assert(await page.evaluate(()=>!held.size&&stick===null));
    await touch('Cancel');
    await page.setViewportSize({width,height});
    await page.keyboard.press('p');
    await tap('back');
    assert.equal((await tick()).mode,'start');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'', 'tower exit must not focus overwrite');
    const button=async (mask,axes=[0,0,0,0])=>page.evaluate(({mask,axes})=>{
        const gp={mapping:'standard',axes,buttons:Array.from({length:16},(_,i)=>({pressed:!!(mask&1<<i)}))};
        Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[gp]});
        window.step();
        return mode;
    },{mask,axes});
    await button(0);
    await button(1<<13); // move down from the weapon row to 北塔试招
    await button(0);
    assert.equal(await button(1),'duel');
    assert.equal(await button(1),'duel'); // opening press cannot toggle the cord
    await button(0);
    await button(1<<13);
    await button(0);
    assert.equal(await button(1),'play');
    await button(0);
    const strafe=[1,0,-1,0];
    await button(4|16|32,strafe);
    const gp=await tick(0);
    assert(gp.x>start.x&&gp.aim&&gp.captured===32&&gp.attack&&gp.lift===3&&!gp.stepMode);
    await button(0,strafe);
    const whiff=await tick(4);
    assert.equal(whiff.count,0);
    assert.equal(whiff.after,7);
    assert.equal(whiff.kills,0);
    assert.equal(whiff.travel,4);
    await button(2);
    assert((await tick(0)).roll>0);
    await button(512);
    assert.equal((await tick()).mode,'pause');
    await button(0);
    await button(1);
    await button(4,strafe);
    assert.equal((await tick()).aim,0);
    assert.equal(await page.evaluate(()=>canvas.getContext('webgl').getError()),0);
    console.log(width,'simultaneous touch, cancel, keys, standard pad, skill miss and pause PASS');
    assert.equal(await page.evaluate(()=>localStorage.getItem(saveKey)),existing);
    await page.reload();
    await tap('resume');
    assert.deepEqual(await page.evaluate(()=>[read(75),read(60),read(6),trial]),[0,36,7,false]);
    assert.deepEqual(errors,[]);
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
        const layouts=process.env.COMPACT?[[320,568],[568,320]]:[[390,844],[844,390]];
        for(const [w,h] of layouts){
            await run(browser,url,w,h,w>h);
        }
    } finally { server.close(); await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
