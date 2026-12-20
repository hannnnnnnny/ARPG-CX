// Compare WebGL output from two local builds at the same combat ticks.
// Supplementary renderer fixture only. The chapter test covers actual taps.
const {chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const files=process.argv.slice(2);
assert.equal(files.length,2,'supply original and candidate HTML');
const pages=files.map(name=>fs.readFileSync(name));
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(pages[Number(req.url.slice(1))]);
});
async function sample(browser,i){
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+server.address().port+'/'+i);
    await page.waitForSelector('#cleaver');
    const frames=await page.evaluate(()=>{
        const shots=[],gl=canvas.getContext('webgl');
        function snap(){
            paint();
            assertGL();
            const pixels=new Uint8Array(canvas.width*canvas.height*4);
            gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            let src='';
            for(let i=0;i<pixels.length;i+=16384)src+=String.fromCharCode(...pixels.subarray(i,i+16384));
            shots.push(btoa(src));
        }
        function assertGL(){if(gl.getError())throw Error('invalid GL state');}
        snap();
        for(const heavy of [0,1]){
            w.start(heavy);beat=2;w.travel(1,0);
            for(let i=0;i<100;i++){
                w.tick(4096,0,0);
                if([9,60,74,87].includes(i))snap();
            }
            if(!w.claim())throw Error('duel did not finish');
            w.tick(0);w.tick(2);w.tick(16);w.tick(0);
            beat=3;w.travel(2,0);
            let struck=false;
            for(let i=0;i<120;i++){
                w.tick(4096,0,0);
                if(!struck&&read(7)){snap();struck=true;}
                if(i===113)snap();
            }
            beat=6;w.travel(3,0);
            for(const [x,y] of [[100,50],[-80,100],[40,-100],[-100,-20]]){
                w.tick(0,x,y);snap();
            }
            beat=10;w.travel(0,0);snap();
        }
        return shots;
    });
    await page.close();
    return frames.map(x=>Buffer.from(x,'base64'));
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        const before=await sample(browser,0),after=await sample(browser,1);
        let worst=0;
        for(let i=0;i<before.length;i++){
            const a=before[i],b=after[i];
            assert.equal(a.length,b.length);
            let diff=0;
            for(let k=0;k<a.length;k+=4){
                if(Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2])>10)diff++;
            }
            worst=Math.max(worst,diff);
        }
        console.log(before.length,'frames. Largest pixel difference count',worst);
        assert(worst<12);
    }finally{server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
