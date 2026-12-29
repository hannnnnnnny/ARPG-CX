// A real continuation through the chapter controls. Only the browser clock
// and the starting checkpoint are supplied, never combat state or commands.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http');
const html=fs.readFileSync('build/mobile/index.html');
const server=http.createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
async function check(browser,url,width,height,heavy){
    const save={version:1,beat:3,heavy,rune:0,style:1};
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        reducedMotion:heavy?'reduce':'no-preference',
        storageState:{cookies:[],origins:[{origin:url,localStorage:[
            {name:'draemvorn.chapter1.v1',value:JSON.stringify(save)}]}]}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.next=()=>frame(t+=1000/30);
        window.sample=()=>{
            const chips=[],sparks=[],targets=[],s=sceneView;
            for(let i=16;s[i];i+=16){
                if(s[i]===11) chips.push([s[i+1],s[i+2],s[i+3]]);
                if(s[i]===5) sparks.push([s[i+6],s[i+7]]);
                if(s[i]<=3) targets.push(s[i+9]);
            }
            return {chips,sparks,targets,tick:read(14),links:read(34),count:read(29),
                guard:read(82),breaks:read(19),chain:read(84),text:$('rune').textContent,
                ring:getComputedStyle($('atk').lastElementChild,'::before').backgroundImage,
                gl:canvas.getContext('webgl').getError()};
        };
    });
    await page.goto(url);
    await page.locator('#resume').tap();
    await page.keyboard.down('d');
    await page.keyboard.down('Space');
    const hit=n=>page.evaluate(n=>{
        for(let i=0;i<70&&read(29)<n;i++)next();
        return sample();
    },n);
    const first=await hit(1);
    assert.equal(first.count,1);
    assert.equal(first.guard,1);
    assert.match(first.text,/再近些/);
    assert.equal(first.breaks,0);
    assert.equal(first.chain,heavy?0:360);
    assert.equal(first.ring.includes('conic-gradient'),!heavy);
    assert(first.chips.length>0&&first.chips.every(([id,hp,q])=>id>0&&hp>0&&hp<=1&&q===1));
    if(!heavy){
        assert(first.sparks.some(([dx,dy])=>dx>0&&dy<0));
        const second=await hit(2);
        assert.equal(second.breaks,1);
        assert.equal(second.guard,0);
        assert.deepEqual(second.targets.sort(),[1,2]);
        assert(second.chips.some(c=>c[2]<1));
        const third=await hit(3);
        assert.equal(third.chain,0);
        assert.equal(third.chips.length,2);
        assert(third.sparks.some(v=>v[1]<0)&&third.sparks.some(v=>v[1]>0));
    }
    await page.keyboard.up('Space');
    await page.keyboard.up('d');
    const before=await page.evaluate(()=>sample());
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>{for(let i=0;i<12;i++)next();return read(14)}),before.tick);
    await page.keyboard.press('Escape');
    const later=await page.evaluate(()=>{for(let i=0;i<32;i++)next();return sample()});
    assert.equal(later.chips.length,0);
    assert.equal(later.links,heavy);
    assert.equal(later.count,before.count);
    assert.equal(later.gl,0);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,heavy?'stored cleaver':'twin arc',first.tick,before.tick,later.tick);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        await check(browser,url,844,390,0);
        await check(browser,url,320,568,1);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
