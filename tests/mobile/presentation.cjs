// Actual taps on the bundled entry. CAPTURE_ONLY allows Arc 11 comparisons.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const file=fs.readFileSync(process.argv[2]||'build/mobile/index.html');
const out=process.env.SHOTS, compare=!!process.env.CAPTURE_ONLY;
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(file);
});
async function check(browser,url,width,height){
    const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
        deviceScaleFactor:Number(process.env.DPR||1)});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:'))errors.push(r.url());});
    const shot=async name=>{
        if(!compare){
            const bad=await p.evaluate(()=>{
                const failures=[];
                for(const el of document.querySelectorAll('button,#pad')){
                    const r=el.getBoundingClientRect();
                    if(!r.width)continue;
                    if(r.x<0||r.y<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.height<41)
                        failures.push([el.id,'bounds',r.toJSON()]);
                    if(el.disabled)continue;
                    // Exercise the centre and thumb-sized inner disc, including
                    // contacts close to other buttons, the HUD and the stick.
                    for(let k=-1;k<8;k++){
                        const d=k<0?0:.4,a=k*Math.PI/4;
                        const hit=document.elementFromPoint(r.x+r.width*(.5+d*Math.cos(a)),
                            r.y+r.height*(.5+d*Math.sin(a)));
                        if(!el.contains(hit))failures.push([el.id,k,hit?.id]);
                    }
                }
                if(mode==='start'){
                    if(document.querySelector('.hud').getClientRects().length)failures.push('life on title');
                    if(document.querySelector('#cover img').naturalWidth<800)failures.push('cover');
                }else if(mode==='play'){
                    const menu=document.getElementById('mute').getBoundingClientRect();
                    for(const id of ['life','rune','track','ward']){
                        const part=document.getElementById(id).getBoundingClientRect();
                        if(part.bottom>menu.top&&part.top<menu.bottom&&part.right>menu.left)
                            failures.push([id,'under audio control']);
                    }
                    const layer=document.getElementById(document.getElementById('stage').dataset.place);
                    const box=layer.getBoundingClientRect();
                    if(getComputedStyle(layer).opacity!=='1'||!layer.naturalWidth||
                       box.left>.5||box.right<innerWidth-.5||box.height<innerHeight*.7)failures.push('scenery');
                }
                return failures;
            });
            assert.deepEqual(bad,[],width+' '+name+' '+JSON.stringify(bad));
        }
        if(out)await p.screenshot({path:path.join(out,width+'-'+name+'.png')});
    };
    const tap=id=>p.locator('#'+id).tap({timeout:6000});
    await p.goto(url);
    await p.waitForSelector('#trial');
    await shot('title');
    await tap('go');await shot('inn');
    await tap('use');await shot('npc');
    await p.reload();
    await tap('trial');await shot('duel');
    await tap('cleaver');await shot('tower');
    await tap('throw');await p.waitForTimeout(140);await shot('lamp');
    await tap('pulse');await p.waitForTimeout(450);await shot('fight');
    await p.close();
    assert.deepEqual(errors,[]);
    console.log(width,height,compare?'captured':'presentation PASS');
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
        await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
        for(const [width,height] of [[390,844],[844,390],[320,568],[568,320]])
            await check(browser,'http://127.0.0.1:'+server.address().port,width,height);
    }finally{await browser.close(); server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
