// Drive the bundled page exclusively with touch events. Fast-forward
// presentation time so every path can be repeated in both orientations.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const dir = path.resolve(__dirname, '../../build/mobile');
async function run(browser, url, width, height) {
    const page = await browser.newPage({viewport:{width,height}, hasTouch:true, isMobile:true,
        reducedMotion:width === 844 ? 'reduce' : 'no-preference'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
        let time = .05, queue = [];
        window.requestAnimationFrame = fn => queue.push(fn);
        window.advance = n => {
            while (n--) {
                time += 1000 / 60;
                const batch = queue;
                queue = [];
                for (const fn of batch) fn(time);
            }
        };
    });
    await page.goto(url+'?practice');
    const tap = id => page.locator('#' + id).tap();
    await tap('go');
    const client = await page.context().newCDPSession(page);
    const touch = async down => {
        const r = await page.locator('#atk').boundingBox();
        await client.send('Input.dispatchTouchEvent', {type:down?'touchStart':'touchEnd',
            touchPoints:down?[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]:[]});
        await page.waitForFunction(on => held.size === Number(on), down, {polling:10});
    };
    await page.evaluate(() => {
        window.sfx = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
            sfx.push(Object.keys(bank).find(k => bank[k] === this.buffer));
            return start.apply(this,args);
        };
    });
    const step = n => page.evaluate(n => {
        advance(n);
        return [mode, read(1), read(3), read(14), read(18), read(19), read(21), read(22)];
    }, n);
    const clean = ['play',120,0,0,0,0,0,0];
    for (const id of ['breaker','blade','plain']) {
        assert.deepEqual(await step(4), clean);
        await touch(true);
        assert.equal((await step(240))[0], 'choice');
        await touch(false);
        const r = await page.locator('#'+id).boundingBox();
        assert(r.x>=0 && r.x+r.width<=width && r.y>=0 && r.y+r.height<=height);
        await tap(id);
        assert.equal((await step(10))[0], 'play');
        await touch(true);
        const trace = await page.evaluate(id => {
            const seen = new Set(), hits = {};
            let snapshot;
            for (let i=0; i<950 && mode==='play'; i++) {
                advance(1);
                const active = id==='breaker' ? read(25) : read(26);
                if (active) {
                    seen.add(read(23));
                    if (!snapshot && (id==='breaker' || active===2)) snapshot = canvas.toDataURL();
                }
                hits[read(23)] = [read(19),read(21),read(22)];
            }
            return {seen:[...seen],hits,snapshot,sounds:[...new Set(sfx)]};
        },id);
        await touch(false);
        const result = await step(2);
        assert.equal(result[0],'win');
        assert.equal(result[2],5);
        if (id!=='plain') {
            assert.deepEqual(trace.seen,[3,5]);
            assert(trace.sounds.includes(id==='breaker'?'break':'blade'));
            for (const k of id==='breaker'?[0]:[1,2]) {
                assert(trace.hits[3][k]>0 && trace.hits[5][k]>trace.hits[3][k]);
            }
            fs.writeFileSync(path.join(dir,width+'-'+id+'.png'),Buffer.from(trace.snapshot.split(',')[1],'base64'));
        } else assert.deepEqual(result.slice(4),[0,0,0,0]);
        console.log(width, id, result, trace.hits);
        await tap('go');
        await page.evaluate(() => sfx.length=0);
    }
    await tap('atk');
    const before = await step(12);
    await tap('pause');
    assert.deepEqual((await step(120)).slice(1),before.slice(1));
    await tap('go');
    assert.equal((await step(1700))[0],'loss');
    await tap('go');
    assert.deepEqual(await step(4),clean);
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(() => localStorage.length),0);
    console.log(width,'pause, loss, replay, no local storage PASS');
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
        await run(browser,url,390,844);
        await run(browser,url,844,390);
    } finally { server.close(); await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
