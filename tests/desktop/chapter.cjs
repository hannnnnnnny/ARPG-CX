// Simulate the launcher's HTTPS mapping with the actual extracted HTML.
// Only rAF time and the resource transport are controlled. No save or combat setup.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const url='https://draemvorn.example/index.html';
const html=process.argv[2]||path.resolve('build/mobile/index.html');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'draemvorn-'));
const errors=[];
let ctx,page;
async function launch(name){
    ctx=await chromium.launchPersistentContext(path.join(tmp,name),{
        executablePath:process.env.CHROMIUM,viewport:{width:1280,height:800},offline:true
    });
    page=ctx.pages()[0];
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
        if(route.request().url()===url)return route.fulfill({path:html,contentType:'text/html'});
        errors.push(route.request().url());
        return route.abort();
    });
    await page.addInitScript(()=>{
        let queue=[],now=.01;
        window.requestAnimationFrame=f=>queue.push(f);
        window.advance=(dt=96)=>{
            now+=dt;
            queue.splice(0).forEach(f=>f(now));
        };
        window.cues=[];
        const start=AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start=function(...args){
            cues.push(Object.keys(bank).find(key=>this.buffer===bank[key]));
            return start.apply(this,args);
        };
    });
    await page.goto(url);
    await page.waitForSelector('#go');
}
const click=id=>page.locator('#'+id).click({force:true});
const state=()=>page.evaluate(()=>[mode,beat]);
const press=key=>page.keyboard.press(key);
async function use(stage,talk=false){
    assert.deepEqual(await state(),['play',stage]);
    for(let i=0;i<50;i++){
        const move=await page.evaluate(()=>{
            if(nearPoint())return null;
            const [x,y]=current().point;
            return Math.abs(x-read(8))>Math.abs(y-read(9))?
                x>read(8)?'d':'a':y>read(9)?'s':'w';
        });
        if(!move)break;
        await page.keyboard.down(move);
        await page.evaluate(()=>advance());
        await page.keyboard.up(move);
    }
    assert(await page.evaluate(()=>nearPoint()));
    await press('Enter');
    if(talk){
        assert.deepEqual(await state(),['talk',stage]);
        await press('Enter');
    }
}
async function fight(stage){
    assert.deepEqual(await state(),['play',stage]);
    await page.keyboard.down('Space');
    const kills=await page.evaluate(()=>{
        for(let i=0;i<200&&mode==='play'&&!exploring();i++)advance();
        return read(3);
    });
    await page.keyboard.up('Space');
    assert.equal(kills,stage===2?1:2);
    if(stage===2){
        await press('Enter');
        assert.deepEqual(await state(),['choice',2]);
        await click('bolt');
    }
    assert.deepEqual(await state(),['play',stage+1]);
    console.log('Cleared',stage,kills);
}
(async()=>{
    try{
        await launch('preview');
        await click('remember');
        await click('go');
        await use(0,true);
        await use(1);
        await fight(2);
        // Lose after selecting a rune through the actual first encounter.
        const checkpoint=await page.evaluate(()=>localStorage.getItem(saveKey));
        assert.equal(JSON.parse(checkpoint).rune,7);
        // The desktop HUD and the targeted attack must work together in the
        // real journey, without loading a fixture or setting combat state.
        const field=await page.locator('canvas').boundingBox();
        const [east,south]=await page.evaluate(()=>[sceneView[17],sceneView[18]]);
        await page.mouse.move(field.x+field.width*(.5+(east-160)/232),
            field.y+field.height*(.5+((south-104)*.8+6)/145));
        await page.mouse.down();
        await page.keyboard.down('d');
        const contact=await page.evaluate(()=>{
            for(let i=0;i<80&&!read(29);i++)advance(1000/30);
            const chips=[];
            for(let i=16;sceneView[i];i+=16)
                if(sceneView[i]===11)chips.push(sceneView[i+3]);
            const ring=getComputedStyle($('atk').lastElementChild,'::before');
            return [surface.hasPointerCapture(firing),!!read(45),read(29),read(84),
                ring.backgroundImage.includes('conic-gradient'),chips.includes(1),
                canvas.getContext('webgl').getError()];
        });
        await page.keyboard.up('d');
        await page.mouse.up();
        assert.deepEqual(contact,[true,true,1,360,true,true,0]);
        const danger=await page.evaluate(()=>{
            let warned=false,cut=false;
            for(let i=0;i<500&&mode==='play';i++){
                advance();
                for(let j=16;sceneView[j];j+=16){
                    if(sceneView[j]>3)continue;
                    if(sceneView[j+4]>0)warned=true;
                    if(warned&&sceneView[j+14]>0)cut=true;
                }
            }
            return [warned,cut];
        });
        assert.deepEqual(danger,[true,true]);
        console.log('Wharf mouse hit, chain ring, HP chip and enemy warning/release PASS');
        assert.deepEqual(await state(),['loss',3]);
        await press('2');
        assert.deepEqual(await state(),['loss',3]);
        await press('1');
        assert.deepEqual(await page.evaluate(()=>[mode,beat,read(6),read(1)===read(2),
            remember,localStorage.getItem(saveKey)]),['play',3,7,true,true,checkpoint]);
        await fight(3);
        await use(4,true);
        await use(5);
        await fight(6);
        await use(7);
        assert.equal(await page.evaluate(()=>readStop().beat),8);
        await ctx.close();
        await launch('other');
        assert.equal(await page.locator('#resume').count(),0);
        await ctx.close();
        await launch('preview');
        await click('resume');
        assert.deepEqual(await state(),['play',8]);
        await fight(8);
        await use(9);
        await use(10,true);
        await use(11);
        assert.deepEqual(await state(),['win',11]);
        assert.deepEqual(await page.evaluate(()=>[ac.state,cues.includes('hearth'),readStop().beat]),
            ['running',true,11]);
        await click('go');
        assert.deepEqual(await state(),['play',0]);
        assert.equal(await page.evaluate(()=>readStop().beat),11);
        assert.deepEqual(errors,[]);
        console.log('Offline keyboard, checkpoint relaunch, second profile, hearth audio cue and replay PASS');
    }finally{
        if(ctx)await ctx.close();
        fs.rmSync(tmp,{recursive:true,force:true});
    }
})().catch(e=>{console.error(e);process.exitCode=1;});
