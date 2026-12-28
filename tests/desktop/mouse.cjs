// Actual mouse events over the projected floor, no injected game state.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try {
        const page=await browser.newPage({viewport:{width:1280,height:800}});
        page.setDefaultTimeout(8000);
        await page.addInitScript(()=>{
            let queue=[],time=.01;
            window.requestAnimationFrame=f=>queue.push(f);
            window.tick=()=>{
                time+=1000/30+1e-6;
                queue.splice(0).forEach(f=>f(time));
                return {aim:read(45),angle:read(46),strike:read(47),x:read(8),attack:read(11)};
            };
        });
        const url="https://draemvorn.example/index.html";
        await page.route("**/*",route=>route.request().url()===url?
            route.fulfill({path:process.argv[2]||path.resolve("build/mobile/index.html"),contentType:"text/html"}):route.abort());
        await page.goto(url);
        await page.waitForSelector("#trial");
        const click=id=>page.locator('#'+id).click({force:true});
        await click('trial');
        await click('go');
        const tick=()=>page.evaluate(()=>window.tick());
        await tick();
        const r=await page.locator('canvas').boundingBox();
        const hero=await page.evaluate(()=>[read(8),read(9)]);
        const x=r.x+r.width*(.5+(hero[0]-160)/232);
        const y=r.y+r.height*(.5+((hero[1]-104)*.8+6)/145);
        await page.mouse.click(x-65,y);
        const swing=await tick();
        assert.equal(Math.abs(swing.strike),32);
        assert(swing.attack);
        await page.mouse.move(x,y-90);
        assert.equal(Math.abs((await tick()).angle),16);
        await page.mouse.move(x+140,y);
        await page.mouse.down();
        await page.keyboard.down('a');
        const retreat=await tick();
        assert(retreat.x<hero[0]&&retreat.angle===0);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('a');
        const alias=await tick();
        assert(alias.x<retreat.x&&alias.angle===0);
        await page.keyboard.up('ArrowLeft');
        assert(await page.evaluate(()=>surface.hasPointerCapture(firing)));
        await page.keyboard.press('e');
        await page.keyboard.press('r');
        await tick();
        assert(await page.evaluate(()=>read(50)===3&&read(54)>read(8)));
        for(let i=0;i<5;i++)await tick();
        assert(await page.evaluate(()=>read(53)>0&&read(49)>30&&firing!==null));
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await click('guide');
        const guide=await page.locator('#modal').innerText();
        for(const hint of ['拖动瞄准','按住左键连续攻击','IJKL','右杆瞄准'])assert(guide.includes(hint));
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.evaluate(()=>[mode,cursor,firing,taps]),['play',null,null,0]);
        await page.mouse.move(x+100,y);
        await page.keyboard.down('j');
        assert.equal(Math.abs((await tick()).angle),32);
        await page.keyboard.up('j');
        await page.keyboard.down('Space');
        assert.equal((await tick()).aim,0);
        await page.keyboard.up('Space');
        await page.evaluate(()=>{
            const gp={mapping:'standard',axes:[0,0,0,0],buttons:[{pressed:false}]};
            Object.defineProperty(navigator,'getGamepads',{value:()=>[gp]});
            window.tick();
            gp.axes[0]=1;
            window.tick();
            gp.axes[0]=0;
        });
        assert.equal(await page.evaluate(()=>cursor),null);
        await page.mouse.move(x+100,y);
        await page.mouse.down();
        await page.keyboard.down('d');
        await page.setViewportSize({width:600,height:850});
        await page.waitForFunction(()=>!landscape,null,{polling:30});
        assert.deepEqual(await page.evaluate(()=>[cursor,firing,taps,keyboard,pressedKeys.size]),
            [null,null,0,0,0]);
        await page.keyboard.up('d');
        await page.mouse.up();
        await page.mouse.move(300,300);
        await page.mouse.down();
        assert(await page.evaluate(()=>firing!==null));
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
        assert.deepEqual(await page.evaluate(()=>[mode,cursor,firing,taps]),['pause',null,null,0]);
        console.log('Mouse floor aim, click, strafe, IJKL priority and pause PASS');
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
