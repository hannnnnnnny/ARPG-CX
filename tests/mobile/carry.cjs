// Start at the actual title. No save injection or direct room changes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(process.argv[2]||'build/mobile/index.html');
const server=require('node:http').createServer((_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
// Inspect the actual dynamic WebGL stream, without replacing pose or game state.
async function carry(browser,url,width,height,weapon){
    const heavy=weapon==='cleaver';
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    await page.addInitScript(()=>{
        let frame,t=0;
        window.requestAnimationFrame=f=>frame=f;
        window.advance=()=>frame(t+=1000/30+.01);
        const gl=WebGLRenderingContext.prototype,upload=gl.bufferSubData;
        gl.bufferSubData=function(dest,offset,data,...rest){
            const steel=[],hands=[];
            for(let i=0;i<data.length;i+=6){
                const rgb=(Math.round(255*data[i+3])<<16)|(Math.round(255*data[i+4])<<8)|Math.round(255*data[i+5]);
                if(rgb===0x75889c||rgb===0xe4edf2)steel.push(Array.from(data.slice(i,i+3)));
                if(rgb===0x6d482d)hands.push(Array.from(data.slice(i,i+3)));
            }
            window.geometry={steel,hands};
            return upload.call(this,dest,offset,data,...rest);
        };
    });
    await page.goto(url);
    await page.tap('#'+weapon);
    const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    let low=Infinity;
    const sample=async()=>{
        const {steel,hands,roll}=await page.evaluate(()=>{
            advance();
            return {...geometry,roll:read(12)};
        });
        assert.equal(steel.length,heavy?30:60);
        low=Math.min(low,...steel.map(v=>v[2]));
        assert(low>=1.99,'blade clips floor '+low);
        // Two steel faces, 15 vertices each. Root corners straddle the guard.
        for(let i=0;i<steel.length;i+=30){
            const root=steel[i+1].map((x,j)=>(x+steel[i+16][j])/2);
            const span=distance(root,steel[i+8]);
            assert(Math.abs(span-(heavy?Math.hypot(18,4.6*.85):11))<.001,'stretched blade '+span);
        }
        if(heavy){
            // Centre of each glove cap is repeated once per facet.
            assert.equal(hands.length,42);
            assert(Math.abs(distance(hands[0],hands[21])-4)<.001,'support hand off haft');
        }else assert(distance(steel[8],steel[38])>15,'crossed knives');
        return roll;
    };
    await page.evaluate(()=>advance());
    await sample();
    await page.keyboard.down('a');
    for(let i=0;i<7;i++)await sample();
    await page.keyboard.press('Shift');
    for(let i=8;i>=0;i--)assert.equal(await sample(),i);
    await page.keyboard.up('a');
    await sample();
    console.log('PASS',width,weapon,'walk, roll and recover, min clearance',low);
    await page.close();
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const url='http://127.0.0.1:'+server.address().port;
        for(const [w,h] of [[320,568],[844,390]])for(const weapon of ["go","cleaver"])await carry(browser,url,w,h,weapon);
    }finally{server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
