// Frame-step the actual page through Chromium touch events at 60 Hz.
// Only the display clock is controlled. No direct WASM input or state edits.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const file = process.argv[2] || path.resolve(__dirname, '../../build/mobile/index.html');
const baseline = process.argv.includes('--baseline');

async function test(browser, url, width, height) {
    const p = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    await p.addInitScript(() => {
        // Track the first submitted ground ring vertex. Project it onto
        // the canvas at subpixel precision, without synchronous readback.
        const upload = WebGLRenderingContext.prototype.bufferSubData;
        WebGLRenderingContext.prototype.bufferSubData = function(target,offset,vertices) {
            if (target===this.ARRAY_BUFFER && vertices.length)
                window.ringX = (vertices[0]-32)*this.canvas.width/256;
            return upload.apply(this,arguments);
        };
        let time = .05, queued = [];
        window.requestAnimationFrame = f => queued.push(f);
        window.advance = frames => {
            for (let i = 0; i < frames; i++) {
                time += 1000 / 60;
                const batch = queued;
                queued = [];
                for (const f of batch) f(time);
            }
        };
    });
    await p.goto(url+'?practice');
    await p.locator('#go').tap();
    const c = await p.context().newCDPSession(p);
    // CDP may acknowledge an input before Chromium dispatches pointercancel.
    // Step the clock only after every pointer in the sample reached the page.
    let fingers = 0;
    async function dispatch(type, ...touchPoints) {
        const name = {Start:'pointerdown', Move:'pointermove', End:'pointerup', Cancel:'pointercancel'}[type];
        await p.evaluate(([name, count]) => {
            window.delivered = new Promise(resolve => {
                function track() {
                    if (--count) return;
                    removeEventListener(name, track, true);
                    resolve(true);
                }
                addEventListener(name, track, true);
                setTimeout(() => resolve(false), 2000);
            });
        }, [name, touchPoints.length || fingers]);
        await c.send('Input.dispatchTouchEvent', {type:'touch' + type, touchPoints});
        assert(await p.evaluate(() => window.delivered), name + ' delivered');
        fingers = touchPoints.length;
    }
    const point = async (id, name, offset=0) => {
        const r = await p.locator('#' + name).boundingBox();
        return {id, x:r.x+r.width/2+offset, y:r.y+r.height/2};
    };
    const right = await point(1,'pad',48), left = await point(1,'pad',-48);
    const attack = await point(2,'atk'), dodge = await point(3,'roll');
    const frame = frames => p.evaluate(n => {
        advance(n);
        let marker = window.ringX;
        if (marker === undefined) {
            // Older 2D baseline builds used a mint arrow.
            const data = ctx.getImageData(0,128,canvas.width,9).data;
            marker = -1;
            for (let i=0; i<data.length; i+=4)
                if (data[i]<160 && data[i+1]>185 && data[i+2]>165) {
                    marker = i/4 % canvas.width;
                    break;
                }
        }
        return {tick:read(14),x:read(8),marker,attack:read(11),hits:read(10),roll:read(12),cd:read(4)};
    }, frames);
    const start = await frame(0);
    await dispatch('Start', right);
    const press = await frame(2);
    await dispatch('Move', left);
    const reverse = await frame(2);
    await dispatch('End');
    const release = await frame(2);
    await dispatch('Start', attack);
    await dispatch('Cancel');
    const canceled = await frame(2);
    console.log(width, 'down/reverse/release x', [start,press,reverse,release].map(s=>s.x),
        'marker pixels', [start,press,reverse,release].map(s=>s.marker), 'canceled attack', canceled.attack);
    if (!baseline) {
        assert(press.x > start.x && reverse.x < press.x && release.x === reverse.x);
        assert(start.marker >= 0 && press.marker > start.marker && reverse.marker < press.marker);
        assert.equal(canceled.attack, 0);
    }
    await frame(12);
    await dispatch('Start', right, attack, dodge);
    const rolling = await frame(2);
    const last = await frame(16);
    const next = await frame(2);
    await dispatch('End');
    const stopped = await frame(30);
    console.log(width, 'roll ticks left',rolling.roll,last.roll,'attack on final/next tick',
        last.attack,next.attack,'hits after release',stopped.hits-next.hits);
    assert(rolling.roll && !last.roll && next.attack && stopped.hits===next.hits);
    if (!baseline) {
        assert(last.attack);
        assert.equal(stopped.attack, 0);
        await dispatch('Start', left);
        const moving = await frame(2);
        await dispatch('Cancel');
        const resting = await frame(4);
        assert.equal(resting.x, moving.x);
        await frame(2 * (resting.cd - 3));
        await dispatch('Start', dodge);
        await dispatch('End');
        assert.equal((await frame(4)).roll, 0);
        assert.equal((await frame(2)).roll, 8);
        // Attack while rolling and lift before the final step.
        await dispatch('Start', attack);
        await frame(4);
        await dispatch('End');
        const released = await frame(24);
        assert.equal(released.hits, stopped.hits);
        assert.equal(released.attack, 0);
        console.log(width, 'stick cancel, two-tick roll grace and no release follow-up PASS');
    }
    // An uncommitted early roll can still be withdrawn. A completed
    // press in the same grace window remains valid after another cancel.
    if (!baseline) for (const source of ['touch','key','cancel','pause']) {
        await p.reload();
        await p.locator('#go').tap();
        await p.keyboard.press('Shift');
        const firstRoll = await frame(2);
        assert.equal(firstRoll.roll, 8);
        assert.equal((await frame(2*(firstRoll.cd-3))).cd, 3);
        if (source === 'touch') await p.tap('#roll');
        if (source === 'key' || source === 'pause') await p.keyboard.press('Shift');
        await dispatch('Start', dodge);
        assert.equal((await frame(2)).cd, 2);
        await dispatch('Cancel');
        if (source === 'pause') {
            await p.keyboard.press('Escape');
            await p.keyboard.press('Escape');
        }
        assert.equal((await frame(2)).roll, 0);
        assert.equal((await frame(2)).roll, source==='key'||source==='touch'?8:0, source);
    }
    // A fresh run isolates shallow input and forward movement across
    // contact. Include frames between logic ticks.
    await p.reload();
    await p.locator('#go').tap();
    const origin = await frame(0);
    await dispatch('Start', await point(1,'pad',8));
    const small = [];
    for (let i=0; i<14; i++) small.push((await frame(1)).marker);
    await dispatch('End');
    await dispatch('Start', right, attack);
    const moving = [];
    for (let i=0; i<50; i++) moving.push(await frame(1));
    await dispatch('End');
    const first = small.findIndex(m => m !== origin.marker);
    const contact = moving.findIndex(s => s.hits);
    const trace = moving.slice(contact-2,contact+4).map(s => s.marker);
    console.log(width, '8px nudge, first visible frame', first < 0 ? 'none in 14' : first+1,
        'contact positions', trace);
    if (!baseline) {
        assert(first >= 0 && first < 2);
        assert(contact > 1 && trace.length === 6);
        assert(trace.every((m,i) => m >= 0 && (!i || m >= trace[i-1])));
    }
    await p.close();
}

(async()=>{
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
    const html = fs.readFileSync(file);
    const server = http.createServer((req,res) => {
        res.setHeader('content-type','text/html; charset=utf-8');
        res.end(html);
    });
    try {
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const url = 'http://127.0.0.1:' + server.address().port;
        await test(browser,url,390,844);
        await test(browser,url,844,390);
    } finally {
        server.close();
        await browser.close();
    }
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1;});
