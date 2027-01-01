// Drive the shipping HTML with browser touches. No direct commands to WASM.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const dir = path.resolve(__dirname, '../../build/mobile');

async function run(browser, url, width, height, rune) {
    const page = await browser.newPage({viewport: {width, height}, hasTouch: true, isMobile: true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url+'?practice');
    const wait = stage => page.waitForSelector('body[data-stage="' + stage + '"]', {timeout: 35000});
    const tap = id => page.locator('#' + id).tap();
    const shot = id => page.screenshot({path: path.join(dir, width + '-' + id + '.png')});
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent',
        {type: 'touch' + type, touchPoints});
    async function pos(name, id, dx = 0, dy = 0) {
        const {x, y, width: w, height: h} = await page.locator('#' + name).boundingBox();
        assert(x >= 0 && y >= 0 && x + w <= width && y + h <= height, name + ' visible');
        return {id, x: x + w / 2 + dx, y: y + h / 2 + dy};
    }
    const stats = () => page.evaluate(() => [read(0), read(1), read(3), read(6), read(14)]);
    await wait('start');
    assert.match(await page.title(), /Draemvorn · 第一章 · 熄灯的驿站 · 雨霁 · 3D/);
    await shot('title');
    await tap('go');
    await wait('play');
    assert.deepEqual(await stats(), [0, 120, 0, 0, 0]);
    const attack = await pos('atk', 1), move = await pos('pad', 2, 34, 10);
    const roll = await pos('roll', 3);
    await pos('heal', 4);

    // Observe actual buffer starts, including distance on the contact tick.
    await page.evaluate(() => {
        window.events = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
            const name = Object.keys(bank).find(k => bank[k] === this.buffer);
            events.push({name, tick: read(14), hits: read(10), range: read(15) - read(8),
                recoil: read(17), pose: read(11)});
            if (name === 'impact' && !window.firstFrame)
                requestAnimationFrame(() => {
                    // A new compositing frame may have discarded the WebGL buffer.
                    paint(presentedAlpha);
                    window.firstFrame = canvas.toDataURL();
                });
            return start.apply(this, args);
        };
    });
    if (rune === 'bolt') {
        await touch('Start', attack, move);
        await page.waitForFunction(() => read(8) > 121 && read(9) > 104 && read(11));
        assert.deepEqual(await page.evaluate(() => [...new Set(events.map(e => e.name))]), ['swing']);
        await touch('Start', attack, move, roll);
        await page.waitForFunction(() => read(4) > 0);
        await touch('End');
        await tap('pause');
        await wait('pause');
        const frozen = await stats();
        await page.waitForTimeout(180);
        assert.deepEqual(await stats(), frozen);
        await tap('go');
    }
    await touch('Start', attack);
    await wait('choice');
    await touch('End');
    await shot('choice');
    assert.equal((await stats())[0], 2, 'release must not choose a rune');
    const {events, rms, peak, frame} = await page.evaluate(() => {
        const rms = Object.values(bank).map(buf => {
            const v = buf.getChannelData(0);
            return Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length);
        });
        const peak = bank.impact.getChannelData(0).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
        return {events: window.events, rms, peak, frame: window.firstFrame};
    });
    assert(rms[1] > rms[0] * 4 && rms[0] > .001);
    assert(peak < .95 && rms[1] > .16 && rms[1] <= .171);
    const hits = events.filter(e => e.name === 'impact');
    // In wave one each ordinary hit must start exactly one impact sample
    // on the contact pose. The dead foe no longer ages its recoil counter.
    assert(hits.length >= 3 && hits.every((e, i) => e.hits === i + 1 && e.pose === 6));
    assert(hits.slice(0, -1).every(e => e.recoil === 3));
    assert.equal(hits.length, await page.evaluate(() => read(10)));
    assert(events.filter(e => !e.hits).every(e => !e.recoil && e.name !== 'impact'));
    assert.equal(new Set(hits.map(e => e.tick)).size, hits.length);
    if (rune === 'frost') assert(hits[0].range > 25 && hits[0].range <= 38);
    fs.writeFileSync(path.join(dir, width + '-contact.png'), Buffer.from(frame.split(',')[1], 'base64'));
    console.log(width, height, 'first impact', hits[0], 'swing / hit RMS', rms.slice(0, 2));
    await tap(rune);
    await wait('play');
    assert.equal((await stats())[3], rune === 'bolt' ? 7 : 5);
    await touch('Start', attack);
    await wait('win');
    await touch('End');
    await shot('win');
    const result = await stats();
    assert.equal(result[2], 5);
    await tap('go');
    await wait('play');
    assert.deepEqual(await stats(), [0, 120, 0, 0, 0]);
    console.log(width, rune, result, 'win and replay PASS');

    if (rune === 'frost') {
        await tap('mute');
        const count = await page.evaluate(() => window.events.length);
        await tap('atk');
        await page.waitForFunction(() => read(16) > 0);
        await shot('tell');
        await wait('loss');
        assert.equal(await page.evaluate(() => window.events.length), count);
        await tap('go');
        assert.deepEqual(await stats(), [0, 120, 0, 0, 0]);
        await tap('mute');
        await tap('atk');
        await page.waitForFunction(n => window.events.length > n, count);
        console.log(width, 'mute, loss, replay, unmute PASS');
    }
    assert.deepEqual(errors, []);
    await page.close();
}

(async () => {
    const html = fs.readFileSync(path.join(dir, 'index.html'));
    const server = http.createServer((req, res) => {
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
        res.end(html);
    }).listen(0, '127.0.0.1');
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM, headless: true});
    try {
        const url = 'http://127.0.0.1:' + server.address().port;
        await run(browser, url, 390, 844, 'bolt');
        await run(browser, url, 844, 390, 'frost');
    } finally {
        await browser.close();
        server.close();
    }
})().catch(e => { console.error(e.message.slice(0, 500), e.stack.split('\n').slice(-3)); process.exit(1); });
