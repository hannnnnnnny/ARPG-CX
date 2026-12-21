// Real rAF and performance.now, no replacement clock or direct game commands.
// Run the same chapter touch route on two local builds, sequentially.
const {chromium}=require('playwright');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const file=process.argv[2]||'build/mobile/index.html';
const html=fs.readFileSync(file);
const server=http.createServer((req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end(html);
});
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try {
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
        page.on('pageerror',e=>console.error(e.message));
        await page.goto('http://127.0.0.1:'+server.address().port);
        const tap=id=>page.locator('#'+id).tap();
        await tap('go');
        await page.evaluate(()=>{
            const log=window.framesSeen=[], original=room.render;
            let paints=0,cpu=0,uploads=0,spin=0,bolts=0,fallen=0,started=0;
            let vertices=0,draws=0,links=0,audioTime=0;
            const start=AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start=function(...args){
                const before=performance.now();
                try{return start.apply(this,args);}
                finally{ started++;audioTime+=performance.now()-before; }
            };
            room.render=(...args)=>{
                const t=performance.now();
                original(...args);
                cpu+=performance.now()-t;
                paints++;
                const s=args[0];
                if(read(35)===1)spin=1;
                for(let i=16;s[i];i+=16){
                    if(s[i]===6)bolts++;
                    if(s[i]===10)fallen++;
                }
            };
            const gl=canvas.getContext('webgl'),data=gl.bufferData;
            gl.bufferData=function(...args){uploads++;return data.apply(this,args);};
            const draw=gl.drawArrays,link=gl.linkProgram;
            gl.drawArrays=function(...args){draws++;vertices+=args[2];return draw.apply(this,args);};
            gl.linkProgram=function(...args){links++;return link.apply(this,args);};
            const long=window.longTasks=[];
            if(PerformanceObserver.supportedEntryTypes.includes('longtask'))
                new PerformanceObserver(list=>{for(const e of list.getEntries())long.push([e.startTime,e.duration]);})
                    .observe({type:'longtask'});
            function sample(t) {
                log.push({t,now:performance.now(),mode,beat,k:read(3),tick:read(14),a:held.size,
                    paints,cpu,uploads,vertices,draws,links,spin,bolts,fallen,started,audioTime,x:read(8),hp:read(1),s:read(0)});
                paints=cpu=uploads=vertices=draws=links=spin=bolts=fallen=started=audioTime=0;
                requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        });
        const client=await page.context().newCDPSession(page);
        async function down(id,x=0,y=0){
            const box=await page.locator('#'+id).boundingBox();
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
                {id:1,x:box.x+box.width*(.5+x*.33),y:box.y+box.height*(.5+y*.33)}]});
        }
        const up=()=>client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        async function walk(){
            const [x,y]=await page.evaluate(()=>{
                const [a,b]=current().point,dx=a-read(8),dy=b-read(9);
                return [dx/Math.hypot(dx,dy),dy/Math.hypot(dx,dy)];
            });
            await down('pad',x,y);
            await page.waitForFunction(()=>nearPoint());
            await up();
            await tap('use');
        }
        async function battle(stage) {
            await down('atk');
            await page.waitForFunction(s=>s===2?read(3)===1:beat!==s,stage);
            await page.waitForTimeout(480);
            await up();
        }
        await tap('use');await tap('go');await walk();
        await battle(2);
        if(await page.locator('#use').isVisible())await tap('use');
        await tap('bolt');
        await battle(3);
        await walk();await tap('go');await walk();
        await battle(6);
        const {frames,long}=await page.evaluate(()=>({frames:framesSeen,long:longTasks}));
        if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify({frames,long}));
        const p=(a,q)=>+[...a].sort((a,b)=>a-b)[Math.floor(q*(a.length-1))].toFixed(2);
        const kills=[];
        for(let i=1;i<frames.length;i++){
            const f=frames[i],prev=frames[i-1];
            if(f.k<=prev.k||![2,3,6].includes(prev.beat))continue;
            const next=frames.slice(i+1).find(a=>a.paints);
            const near=frames.slice(i).filter(a=>a.t-f.t<400);
            const spans=near.map((a,j)=>a.t-frames[i+j-1].t);
            const result={stage:prev.beat,killed:f.k-prev.k,state:f.mode,
                nextPaintMs:next?+(next.t-f.t).toFixed(1):null,painted:near.filter(a=>a.paints).length,frames:near.length,
                simTicks:near.at(-1).tick<f.tick?'reset':near.at(-1).tick-f.tick,p50:p(spans,.5),p95:p(spans,.95),max:p(spans,1),
                drawMaxMs:p(near.map(a=>a.cpu),1),uploads:near.reduce((n,a)=>n+a.uploads,0),
                longTasks:long.filter(([start,d])=>start<f.now+400&&start+d>f.now-30).length};
            kills.push(result);
            console.log(JSON.stringify(result));
        }
        assert.equal(kills.reduce((n,k)=>n+k.killed,0),5);
        const play=frames.map((a,i)=>i&&a.mode==='play'&&a.paints&&[2,3,6].includes(a.beat)?a.t-frames[i-1].t:0).filter(Boolean);
        const choice=frames.find(a=>a.mode==='choice'),picked=frames.find(a=>a.beat===3);
        console.log('fight samples',play.length,'rAF ms p50/p95/max',p(play,.5),p(play,.95),p(play,1),
            'choice after first kill ms',Math.round(choice.t-frames.find(a=>a.k).t),
            'first wharf render ms',picked.cpu.toFixed(2),'uploads',picked.uploads);
    } finally {server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
