const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d', {alpha: false});
const im = ctx.createImageData(canvas.width, canvas.height);
const pixels = new Uint32Array(im.data.buffer), lut = new Uint32Array(65536);
for (let n = 0; n < lut.length; n++)
    lut[n] = 0xff000000 | ((n & 31) << 19) | ((n >> 5 & 63) << 10) | (n >> 11 << 3);

let w, read, mode = 'boot', stick = null, x = 0, y = 0;
let taps = 0, keyboard = 0, prev = 0, acc = 0, earlyRoll = false;
const held = new Map(), A = 4096, D = 4194304, H = 262144;
const keys = {
    KeyW: 4, KeyS: 8, KeyA: 1, KeyD: 2, ArrowUp: 4, ArrowDown: 8,
    ArrowLeft: 1, ArrowRight: 2, Space: A, Digit1: A, ShiftLeft: D, ShiftRight: D, KeyQ: H
};

function clearPad() {
    stick = null;
    x = y = 0;
    $('thumb').style.transform = '';
}

function clearControls() {
    keyboard = taps = 0;
    earlyRoll = false;
    clearPad();
    held.clear();
    document.querySelectorAll('.on').forEach(b => b.classList.remove('on'));
}

let presentedTick = -1, presentedAlpha = 0;
function paint(alpha = 256) {
    // A contact frame presents the current pose immediately. Never draw
    // an earlier time on the following rAF within the same logic tick.
    const tick = read(14);
    if (presentedTick === tick && alpha < presentedAlpha) alpha = presentedAlpha;
    presentedTick = tick;
    presentedAlpha = alpha;
    const ptr = w.frame(alpha);
    const src = new Uint16Array(w.memory.buffer, ptr, 640 * 480);
    for (let row = 0, k = 0; row < canvas.height; row++) {
        let i = (row + 40) * 640 + 64;
        for (let col = 0; col < canvas.width; col++) pixels[k++] = lut[src[i++]];
    }
    ctx.putImageData(im, 0, 0);
}

function hud() {
    const h = read(1), m = read(2), d = read(4), r = read(6);
    $('hp').style.width = h / m * 100 + '%';
    $('life').textContent = '生命 ' + h + ' / ' + m;
    $('kills').textContent = '击杀 ' + read(3) + ' / 3';
    $('rune').textContent = r ? (r === 5 ? '霜冻' : '雷击') +
        (read(7) ? ' ' + Math.ceil(read(7) / 30) + '秒' : ' · 就绪') : '';
    $('roll').lastElementChild.textContent = d ? (d / 30).toFixed(1) + 's' : '闪避';
    $('roll').style.opacity = d ? .54 : 1;
    $('heal').textContent = '药水 ' + read(5);
    $('heal').style.opacity = read(5) ? 1 : .4;
}

// A held attack can end over a newly opened rune card. Require a fresh press.
function activate(id, fn) {
    const b = $(id);
    let down = null;
    b.onpointerdown = e => { down = e.pointerId; };
    b.onpointercancel = () => down = null;
    b.onpointerup = e => {
        if (down === e.pointerId) {
            down = null;
            fn();
        }
    };
    b.onclick = e => { if (e.detail === 0) fn(); };
}

function panel(title, sub, label, fn) {
    $('modal').innerHTML = '<h2>' + title + '</h2><p>' + sub +
        '</p><button class=action id=go>' + label + '</button>';
    activate('go', fn);
}

function show(s) {
    clearControls();
    mode = s;
    presentedTick = -1;
    acc = 0;
    document.body.dataset.stage = s;
    $('controls').hidden = s !== 'play';
    $('modal').hidden = s === 'play';
    $('pause').disabled = s !== 'play';
    hud();
    paint();
    $('hint').textContent = s === 'play' ? '金色标记可命中　·　红圈蓄满前闪避' :
        s === 'choice' ? '第一波已清除 · 生命将回满' : '灰烬试炼 · 弧光版 03';
    if (s === 'start')
        panel('灰烬试炼', '左手摇杆移动，右手长按攻击<br>青色脚环是你，金色标记出现就能打中', '开始战斗', begin);
    if (s === 'pause') panel('已暂停', '战场已冻结', '继续战斗', () => show('play'));
    if (s === 'win' || s === 'loss')
        panel(s === 'win' ? '试炼完成' : '倒在了灰烬中',
            '击杀 ' + read(3) + ' / 3　·　' + (read(14) / 30).toFixed(1) + ' 秒', '再战一次', begin);
    if (s === 'choice') {
        $('modal').innerHTML = '<h2>选择符文</h2><p>普攻击中时触发，每 3 秒一次</p>' +
            '<div class=buttons><button id=frost class="action option">霜冻<small>冻结附近敌人</small></button>' +
            '<button id=bolt class="action option">雷击<small>同时击中两名敌人</small></button></div>';
        activate('frost', () => choose(false));
        activate('bolt', () => choose(true));
    }
}

function begin() {
    unlock();
    w.start();
    show('play');
    sound(POTION);
}

function choose(light) {
    w.tick(0);
    if (light) w.tick(2);
    w.tick(16);
    w.tick(0);
    show('play');
    sound(light ? LIGHTNING : COLD);
}

function pause() {
    if (mode === 'play') show('pause');
}

$('pause').onclick = pause;
for (const [name, bit] of [['atk', A], ['roll', D], ['heal', H]]) {
    const b = $(name);
    b.onpointerdown = e => {
        if (mode !== 'play') return;
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        held.set(e.pointerId, bit);
        taps |= bit;
        b.classList.add('on');
    };
    function finish(e, cancelled) {
        // Normal up is followed by lostpointercapture. Keep a deliberate
        // sub-tick tap, but never replay a cancelled or stolen pointer.
        if (!held.delete(e.pointerId)) return;
        if (![...held.values()].includes(bit)) {
            if (cancelled && !(keyboard & bit)) {
                taps &= ~bit;
                if (bit === D) earlyRoll = false;
            }
            b.classList.remove('on');
        }
    }
    b.onpointerup = e => finish(e, false);
    b.onpointercancel = b.onlostpointercapture = e => finish(e, true);
}

const pad = $('pad');
function move(e) {
    if (stick !== e.pointerId) return;
    const r = pad.getBoundingClientRect();
    const dx = e.clientX - r.x - r.width / 2, dy = e.clientY - r.y - r.height / 2;
    const len = Math.hypot(dx, dy), radius = r.width * .26;
    const k = Math.min(1, radius / (len || 1));
    // A quiet centre for finger jitter, then a quick walking band.
    const travel = Math.max(0, Math.min(1, (len - 3) / (radius - 3)));
    const speed = travel ? .20 + .80 * Math.sqrt(travel) : 0;
    x = Math.round(100 * speed * dx / (len || 1));
    y = Math.round(100 * speed * dy / (len || 1));
    $('thumb').style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
}
pad.onpointerdown = e => {
    if (stick !== null) return;
    e.preventDefault();
    stick = e.pointerId;
    pad.setPointerCapture(stick);
    move(e);
};
pad.onpointermove = move;
pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
    if (stick === e.pointerId) clearPad();
};

onkeydown = e => {
    if (e.repeat) return;
    const bit = keys[e.code];
    if (bit || e.code === 'Enter') e.preventDefault();
    if (mode === 'play') {
        if (e.code === 'Escape' || e.code === 'KeyP') pause();
        else if (bit) { keyboard |= bit; taps |= bit; }
    } else if (mode === 'choice') {
        if (['Digit1', 'ArrowLeft', 'Enter'].includes(e.code)) choose(false);
        else if (['Digit2', 'ArrowRight'].includes(e.code)) choose(true);
    } else if (e.code === 'Enter' || e.code === 'Space') $('go')?.click();
};
onkeyup = e => keyboard &= ~(keys[e.code] || 0);
onblur = pause;
window.addEventListener('pagehide', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
oncontextmenu = e => e.preventDefault();

const step = 1000 / 30;
function loop(now) {
    acc += Math.min(100, now - prev);
    prev = now;
    while (acc >= step) {
        acc -= step;
        if (mode !== 'play') continue;
        let raw = keyboard | taps;
        for (const b of held.values()) raw |= b;
        // One fresh roll press can land up to two updates early. Never
        // buffer a basic attack or auto-repeat a held roll.
        const cd = read(4);
        if ((taps & D) && cd > 1 && cd <= 3) earlyRoll = true;
        if (earlyRoll) {
            if (cd > 1) raw &= ~D;
            else { raw |= D; earlyRoll = false; }
        }
        taps = 0;
        const events = w.tick(raw, x, y);
        sound(events);
        const s = read(0);
        if (s === 2 || s === 4 || s === 5) {
            show(s === 2 ? 'choice' : s === 4 ? 'win' : 'loss');
            break;
        }
        hud();
        // Even after a late browser frame, present contact before the next
        // simulation step can move the blade away. Carry forward spare time.
        if (events & HIT) {
            paint(256);
            requestAnimationFrame(loop);
            return;
        }
    }
    if (mode === 'play' && read(0) === 1) paint(Math.round(256 * acc / step));
    requestAnimationFrame(loop);
}

(async () => {
    try {
        const bytes = Uint8Array.from(atob('EMBED_HERE'), c => c.charCodeAt(0));
        w = (await WebAssembly.instantiate(bytes, {})).instance.exports;
        w._initialize();
        if (!w.boot()) throw Error('sprites');
        w.start();
        read = w.readout;
        show('start');
        requestAnimationFrame(loop);
    } catch (e) {
        $('modal').textContent = '游戏未能加载，请用 Safari 打开。';
        console.error(e);
    }
})();
