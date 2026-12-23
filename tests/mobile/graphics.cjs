// Drive the actual page with browser touch events and a real lost context.
const {chromium}=require('playwright');
const fs=require('node:fs'), http=require('node:http'), assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'build/mobile/index.html');
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
        const page=await context.newPage();
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto('http://127.0.0.1:'+server.address().port);
        const tap=id=>page.locator('#'+id).tap({timeout:5000});
        const cdp=await page.context().newCDPSession(page);
        async function hold(id){
            const box=await page.locator('#'+id).boundingBox();
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
                touchPoints:[{id:1,x:box.x+box.width*(id==='pad'?.81:.5),y:box.y+box.height*.5}]});
        }
        const up=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await tap('cleaver');
        await tap('use');
        await tap('go');
        await hold('pad');
        await page.waitForFunction(()=>nearPoint());
        await up();await tap('use');
        await hold('atk');
        await page.waitForFunction(()=>read(3)===1);
        await up();await tap('use');await tap('bolt');
        await hold('pad');
        await page.waitForFunction(()=>read(8)>95);
        const capture=()=>page.evaluate(()=>[beat,read(6),read(27),read(1),read(14),read(8),read(9)]);
        const lose=async()=>{
            await page.evaluate(()=>{
                const gl=canvas.getContext('webgl');
                window.savedWasm=w;
                window.lostExt=gl.getExtension('WEBGL_lose_context');
                window.lost=window.restored=false;
                canvas.addEventListener('webglcontextlost',()=>window.lost=true,{once:true});
                canvas.addEventListener('webglcontextrestored',()=>window.restored=true,{once:true});
                lostExt.loseContext();
            });
            await page.waitForFunction(()=>window.lost);
        };
        async function restore(){
            await page.evaluate(()=>lostExt.restoreContext());
            await page.waitForFunction(()=>window.restored);
            const result=await page.evaluate(()=>{
                const gl=canvas.getContext('webgl');
                paint();
                // Empty floor is now transparent. Check both the drawn
                // geometry and the independently decoded environment.
                const pixel=new Uint8Array(canvas.width*canvas.height*4);
                gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
                let lit=0;
                for(let i=0;i<pixel.length;i+=4)if(pixel[i]+pixel[i+1]+pixel[i+2]>100)lit++;
                const layer=document.getElementById(document.getElementById('stage').dataset.place);
                if(!layer.naturalWidth||getComputedStyle(layer).opacity!=='1')throw Error('missing ground');
                return [mode,savedWasm===w,gl.getError(),lit,
                    held.size,stick,keyboard,taps,earlyRoll,document.getElementById('modal').textContent];
            });
            console.log('restored',result);
            assert.deepEqual(result.slice(1,3),[true,0]);
            assert(result[3]>40);
            assert.deepEqual(result.slice(4,9),[0,null,0,0,false]);
        }
        const attack=await page.locator('#atk').boundingBox();
        const aim={x:attack.x+attack.width/2,y:attack.y+attack.height/2,id:2};
        const aimingPad=await page.locator('#pad').boundingBox();
        const moving={id:1,x:aimingPad.x+aimingPad.width*.81,y:aimingPad.y+aimingPad.height*.5};
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[moving,aim]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[moving,{...aim,x:aim.x-30}]});
        await page.waitForFunction(()=>read(45)&&pointerAim);
        await lose();
        assert(await page.evaluate(()=>!pointerAim&&!read(45)&&!$('atk').dataset.direction));
        await up();
        const paused=await capture();
        assert.deepEqual(paused.slice(0,3),[3,7,1]);
        await page.setViewportSize({width:844,height:390});
        await page.keyboard.press('Enter');
        await restore();
        assert.deepEqual(await capture(),paused);
        assert.equal(await page.evaluate(()=>mode),'pause');
        await tap('go');
        await page.waitForFunction(t=>read(14)>t+3,paused[4]);
        assert.deepEqual((await capture()).slice(5),paused.slice(5));
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(()=>Math.abs(canvas.width-canvas.clientWidth)<2);
        // Playwright normally keeps every tab focused. Turn off its
        // emulation so that Chromium emits genuine lifecycle events.
        await page.evaluate(()=>{
            window.backgroundEvents=[];
            for(const name of ['blur','freeze','visibilitychange'])
                addEventListener(name,e=>{if(e.isTrusted)backgroundEvents.push(name);},true);
        });
        await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
        const other=await context.newPage();
        await other.bringToFront();
        await cdp.send('Page.setWebLifecycleState',{state:'frozen'});
        await page.waitForTimeout(125);
        await cdp.send('Page.setWebLifecycleState',{state:'active'});
        await page.bringToFront();
        await other.close();
        const events=await page.evaluate(()=>backgroundEvents);
        console.log('trusted lifecycle',events);
        assert(events.length>0);
        await page.waitForFunction(()=>mode==='pause',null,{timeout:2500});
        const background=await capture();
        await page.waitForTimeout(120);
        assert.deepEqual(await capture(),background);
        await tap('go');
        await page.waitForFunction(t=>read(14)>t,background[4]);
        await hold('atk');
        await page.waitForFunction(()=>beat===4);
        await up();
        await lose();
        await restore();
        assert.equal(await page.evaluate(()=>beat),4);
        await tap('go');
        const point=await page.evaluate(()=>current().point);
        const pos=await capture();
        const dx=point[0]-pos[5],dy=point[1]-pos[6],d=Math.hypot(dx,dy);
        const pad=await page.locator('#pad').boundingBox();
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
            touchPoints:[{id:1,x:pad.x+pad.width*(.5+.32*dx/d),y:pad.y+pad.height*(.5+.32*dy/d)}]});
        await page.waitForFunction(()=>nearPoint());
        await up();
        await tap('use');
        await lose();await restore();
        assert.equal(await page.evaluate(()=>mode),'talk');
        await tap('go');
        assert.equal(await page.evaluate(()=>beat),5);
        assert.deepEqual(errors,[]);
        console.log('PASS repeated loss, resize, chapter, weapon, rune, held input, background, resume');
    }finally{server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
