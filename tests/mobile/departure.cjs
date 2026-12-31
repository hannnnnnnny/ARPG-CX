// Start at the actual title. No save injection or direct room changes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function walk(browser,url,width,height){
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        reducedMotion:width===568?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.advance=n=>{while(n--)frame(t+=1000/30)};
    });
    await page.goto(url);
    await page.tap('#go');
    await page.tap('#use');
    await page.tap('#go');
    const sample=n=>page.evaluate(n=>{
        advance(n);
        const rect=canvas.getBoundingClientRect();
        const project=x=>rect.left+rect.width*(x-44)/232;
        return {stage:beat,hero:project(read(8)),door:project(current().point[0]),
            enabled:!$('use').disabled,hint:$('hint').innerText,gl:canvas.getContext('webgl').getError()};
    },n);
    const far=await sample(5);
    assert.equal(far.stage,1);
    assert(!far.enabled && far.hero>=0);
    assert(far.door<width-10,'east exit outside viewport '+JSON.stringify(far));
    assert.match(far.hint,/向右/);
    await page.keyboard.press('Space');
    assert.equal((await sample(1)).stage,1);
    await page.keyboard.down('d');
    const near=await sample(84);
    assert(near.enabled && near.stage===1);
    assert.match(near.hint,/出门/);
    await page.keyboard.down('s');
    const past=await sample(45);
    await page.keyboard.up('s');
    await page.keyboard.up('d');
    assert(!past.enabled && past.hero>past.door);
    assert.match(past.hint,/向左?上/);
    await page.keyboard.press('Escape');
    assert((await page.locator('#modal').innerText()).includes(past.hint));
    await page.tap('#go');
    await page.keyboard.down('w');
    const back=await sample(27);
    await page.keyboard.up('w');
    assert(back.enabled && !back.gl);
    await page.tap('#use');
    assert.deepEqual(await page.evaluate(()=>[beat,mode,read(3)]),[2,'play',0]);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'threshold',Math.round(far.door),past.hint,'back to slope');
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[568,320],[390,844],[844,390]])await walk(browser,url,w,h);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
