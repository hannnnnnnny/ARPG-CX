const canvas = document.querySelector('canvas');
let room, inputEpoch = 0;
let w, read, mode = 'boot', stick = null, x = 0, y = 0;
let taps = 0, keyboard = 0, prev = 0, acc = 0, earlyRoll = false;
const held = new Map(), A = 4096, D = 4194304, H = 262144;
const pressedKeys = new Set();
// Until sampled or released, each pointer owns only its own press.
// Completed taps and keyboard presses survive cancellation of another finger.
const freshTouches = new Map();
const rollTouches = new Set();
function pendingStrike() {
    if (taps & A) return true;
    for (const bit of freshTouches.values()) if (bit === A) return true;
    return false;
}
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
    inputEpoch++;
    resetIntent();
    pressedKeys.clear();
    keyboard = taps = 0;
    earlyRoll = false;
    clearPad();
    held.clear();
    rollTouches.clear();
    freshTouches.clear();
    document.querySelectorAll('.on').forEach(b => b.classList.remove('on'));
}

let presentedTick = -1, presentedAlpha = 0, sceneView;
function paint(alpha = 256) {
    if (!room) return;
    // A panel can present the current pose immediately. Never draw
    // an earlier time on the following rAF within the same logic tick.
    const tick = read(14);
    if (presentedTick === tick && alpha < presentedAlpha) alpha = presentedAlpha;
    presentedTick = tick;
    presentedAlpha = alpha;
    const ptr = w.frame(alpha);
    if (!sceneView || sceneView.buffer !== w.memory.buffer || sceneView.byteOffset !== ptr)
        sceneView = new Float32Array(w.memory.buffer,ptr);
    room.render(sceneView,alpha/256,quiet.matches);
}

let landscape=innerWidth>innerHeight;
window.addEventListener('resize', () => {
    const turned=landscape!==(innerWidth>innerHeight);
    landscape=innerWidth>innerHeight;
    // A captured contact still uses the old button origin after rotation.
    // Ignore mere toolbar resizes and require fresh touches on a new layout.
    if(turned&&chapter&&(stick!==null||held.size||skillTouches.size||lastAim))
        clearControls();
    if (room && read) { room.resize(); paint(); }
});

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const weapons = ['双刃','重刃'];
let heavy = 0;
function insignia(id) {
    const short='<path fill="currentColor" stroke="none" d="M6 2L13 6L23 21L20 23L9 10Z M17 22L25 17L26 20L18 25Z M22 24L24 22L29 28L27 30Z"/>';
    return '<svg viewBox="0 0 32 32" aria-hidden="true">'+(id?
        '<path fill="currentColor" stroke="none" d="M4 27L11 20L8 16L10 15L13 17L23 3L30 1L28 10L21 18L18 17L16 20L19 23L17 25L13 22L7 30Z"/><path stroke="#38505b" d="M14 18L26 5"/>':
        short+'<g transform="translate(32) scale(-1 1)">'+short+'</g>')+'</svg>';
}
const paths = ['普攻', '破势', '回刃'];
const waves = ['初战', '夹击', '纵列'];
function buildName() {
    return read(6) === 5 ? '霜冻' : read(6) === 7 ? '雷击' : paths[read(18)];
}

function label(el, value) {
    if (el.textContent !== value) el.textContent = value;
}

// Round up to a tenth while a cooldown is still live. At one tick the
// previous nearest-tenth formatting showed "0.0s" on a dimmed control.
function cooldownText(ticks) {
    return (Math.ceil(ticks / 3) / 10).toFixed(1) + 's';
}

function hud() {
    const h = read(1), m = read(2), d = read(4), style = read(18);
    const wave = (read(23) - 1) / 2, cd = read(7);
    $('hp').style.width = h / m * 100 + '%';
    label($('life'), '生命 ' + h + ' / ' + m + (read(24) ? ' 盾+' + read(24) : ''));
    const ward=$('ward'), expires=chapter?read(88):0;
    const blocked=chapter&&!!read(90);
    ward.hidden=!expires&&!blocked;
    ward.classList.toggle('absorbed',blocked&&!read(91));
    ward.classList.toggle('broken',blocked&&!!read(91));
    if(blocked)label(ward,read(91)?'盾已击破':'护盾吸收');
    else if(expires)label(ward,'盾 '+cooldownText(expires)+(read(89)?' 后余 '+read(89):''));
    if (!chapter) label($('kills'), waves[wave] + '  ' + (wave + 1) + '/3');
    const guard = style === 1 ? read(82) : 0;
    const ready = ['就绪','再近些','可破防','可夺盾','先闪避'][guard];
    label($('rune'), trial&&read(75)?'广灯':(chapter ? beat >= 3 : wave) ? buildName() + (style || read(6) ?
        (cd ? ' ' + cooldownText(cd) : ' · ' + ready) : '') : mode === 'start' && !chapter ? '' : weapons[heavy]);
    label($('roll').lastElementChild, d ? cooldownText(d) : '闪避');
    $('roll').style.opacity = d ? .54 : 1;
    const flask=read(85);
    label($('heal'), ['药水 '+read(5),'已回血','已满血','已用尽'][flask]);
    $('heal').style.opacity = flask || read(5) ? 1 : .4;
    $('heal').classList.toggle('drank',flask===1);
    $('hp').classList.toggle('drank',flask===1);
    if (chapter) return chapterControls();
    if (mode !== 'play') return;
    const hints = ['金标可命中 · 离开红圈再反击', '贴近破势 · 打断红圈可得护盾', '对齐敌人 · 横移改变回刃路线'];
    let hint = hints[style];
    if (style === 1 && read(25)) hint = '破势！趁现在追击 · 双倍伤害';
    if (style === 2 && read(26)) hint = read(26) === 1 ? '飞刃出手 · 横移接刀' : '回刃 · 让敌人挡在归途上';
    if (read(6)) hint = read(6) === 5 ? '冻住近敌 · 趁机抢攻' : '雷击双敌 · 留意重击红圈';
    label($('hint'), hint);
}

// A held attack can end over a newly opened rune card. Require a fresh press.
function activate(id, fn) {
    const b = $(id);
    let down = null, epoch;
    b.onpointerdown = e => {
        // Touch releases can replace the entire panel before the browser
        // sends its compatibility mousedown. Do not focus the new button
        // underneath (e.g. the overwrite option after leaving the tower).
        if (e.pointerType === 'touch') {
            e.preventDefault();
            b.focus({preventScroll:true});
        }
        down = e.pointerId;
        epoch = inputEpoch;
    };
    b.onpointercancel = () => down = null;
    b.onpointerup = e => {
        if (room && epoch === inputEpoch && down === e.pointerId) {
            down = null;
            fn();
        }
    };
    b.onclick = e => { if (room && e.detail === 0) fn(); };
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
    document.body.classList.toggle('supper', chapter && beat === 11 && s === 'win');
    $('controls').hidden = s !== 'play';
    $('modal').hidden = s === 'play';
    $('pause').disabled = s !== 'play';
    hud();
    paint();
    if (s !== 'play') label($('hint'), s === 'choice'
        ? '普攻命中触发 · 满血出发' : chapter ? '第一章　◆　熄灯的驿站' : '灰烬试炼 · 弧光版 13 · 3D');
    if (s === 'start') {
        if (!chapter) label(document.querySelector('footer'), '弧光版 13 · 3D　◆　灰烬试炼　◆　无存档');
        $('modal').innerHTML = (chapter ? '<h2>选取武器，踏上归途</h2><p>选武器出发 · 左手移动 · 右手互动或攻击</p>' :
            '<h2>选武器开战</h2><p>左手移动 · 右手按住攻击 · 青环是你</p>') +
            '<div class=arms><button id=go>' + insignia(0) +
            '双刃<small>' + (chapter?'连中三击 · 环斩四周':'近身快攻 · 左右连斩') + '</small></button><button id=cleaver>' +
            insignia(1) + '重刃<small>' + (chapter?'首击蓄势 · 再击震退':'长距横扫 · 一击多敌') + '</small></button></div>';
        if (chapter) offerResume();
        activate('go', () => begin(0));
        activate('cleaver', () => begin(1));
    }
    if (s === 'duel') return towerMenu();
    if (s === 'pause') panel('已暂停', (journeyHint(current()) || '战场已冻结') +
        (chapter?'<br><span id=saveStatus>'+saveStatus()+'</span>':''), '继续', () => show('play'));
    if (s === 'pause'&&chapter) {
        cordButton();
        $('modal').insertAdjacentHTML('beforeend','<div class=saves><button id=guide>操作速查</button>'+
            (trial?'<button id=back>返回第一章</button>':'<button id=leave>返回标题</button>')+'</div>');
        activate('guide',()=>show('guide'));
        if(trial)activate('back',backHome);
        else {
            activate('leave',()=>show('leave'));
            if(current().fight&&!exploring()){
                $('guide').insertAdjacentHTML('beforebegin','<button id=retry>重试本战</button>');
                activate('retry',()=>show('retry'));
            }
        }
    }
    if (s==='leave'||s==='retry'||s==='leaveLoss') return exitPanel(s==='retry',s==='leaveLoss');
    if (s === 'guide') {
        const walk = exploring();
        panel(walk?'沿途互动':'战斗操作',
            (walk ? '靠近金标，点右侧互动键' :
                '按住普攻，拖动瞄准 · 投灯后接'+(stepMode?'跃灯冲向灯心':'收索拉近敌人'))+
            '<br><strong>键盘</strong>　WASD 移动 · Shift 闪避'+
            (walk?' · 空格互动':'<br>空格攻击 · IJKL 瞄准 · Q 药水 · E 投灯 → R')+
            '<br><strong>手柄</strong>　左杆移动 · B 闪避'+
            (walk?' · A 互动':'<br>X 攻击 · 右杆瞄准 · Y 药水 · LB 投灯 → RB'),
            '返回暂停菜单',pauseMenu);
    }
    if (s === 'win' || s === 'loss') {
        if (trial) return trialResult(s==='win');
        if (chapter) return chapterResult(s === 'win');
        const summary = ['击杀 ' + read(3) + ' / 5', '破势 ' + read(19) + ' 次 · 夺盾 ' + read(20) + ' 次',
            '去程 ' + read(21) + ' 击 · 回程 ' + read(22) + ' 击'][read(18)];
        panel(s === 'win' ? '三战全胜' : '倒在了灰烬中',
            weapons[heavy] + ' · ' + buildName() + ' · ' + (read(14) / 30).toFixed(1) + ' 秒<br>' + summary,
            '再战一次', () => begin(heavy));
        $('modal').insertAdjacentHTML('beforeend', '<button id=swap>换' + weapons[1-heavy] + '开战</button>');
        activate('swap', () => begin(1-heavy));
    }
    if (s === 'choice') {
        $('modal').innerHTML = '<h2>选择战法</h2><div class=picks>' +
            '<button id=breaker class="action option">◇ 破势<small>近击破防 · 打断得盾</small></button>' +
            '<button id=blade class="action option">↶ 回刃<small>穿透往返 · 横移接刀</small></button>' +
            '<button id=frost class="action option">❄︎ 霜冻<small>冻结近敌 · 延缓重击</small></button>' +
            '<button id=bolt class="action option">ϟ 雷击<small>落雷轰击 · 可击双敌</small></button></div>' +
            '<button id=plain>只用普攻</button>';
        for (const id of ['breaker','blade','frost','bolt','plain']) activate(id, () => choose(id));
    }
}

function equip(id) {
    $('atk').innerHTML = insignia(id) + '<span>' + (id ? '横扫' : '连斩') + '</span>';
}

function begin(id) {
    unlock();
    remember = chapter && mode === 'start' && $('remember').getAttribute('aria-pressed') === 'true';
    trial=stepMode=saveFailed=false;
    heavy = id;
    w.start(id);
    beat = checkpoint = 0;
    if (chapter) w.travel(0,0);
    equip(id);
    show('play');
    sound(POTION);
}

function choose(id) {
    if (mode !== 'choice') return;
    w.tick(0);
    if (id === 'bolt' || id === 'frost') {
        if (id === 'bolt') w.tick(2);
        w.tick(16);
    } else w.technique(['plain','breaker','blade'].indexOf(id));
    w.tick(0);
    if (chapter) return enter(3);
    show('play');
    sound(POTION);
}

function confirmingExit() {
    return mode==='leave'||mode==='retry'||mode==='leaveLoss';
}
function pauseMenu() {
    show('pause');
    $('guide').focus({preventScroll:true});
}

function pause() {
    if (mode === 'play') show('pause');
}

activate('use', interact);
// Hand the next Space back to movement/combat after a header tap.
$('mute').addEventListener('click', () => $('mute').blur());
$('pause').onclick = pause;
for (const [name, bit] of [['atk', A], ['roll', D], ['heal', H]]) {
    const b = $(name);
    if(bit===A)b.onpointermove=aimDrag;
    b.onpointerdown = e => {
        if (mode !== 'play') return;
        if(bit===A)aimPress(e);
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        held.set(e.pointerId, bit);
        freshTouches.set(e.pointerId, bit);
        b.classList.add('on');
    };
    function finish(e, cancelled) {
        // Normal up is followed by lostpointercapture. Keep a deliberate
        // sub-tick tap, but never replay a cancelled or stolen pointer.
        if(bit===A)aimRelease(e,cancelled);
        if (!held.delete(e.pointerId)) return;
        if (freshTouches.delete(e.pointerId) && !cancelled) taps |= bit;
        if (rollTouches.delete(e.pointerId) && !cancelled) earlyRoll = true;
        if (![...held.values()].includes(bit)) b.classList.remove('on');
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
    if (mode !== 'play' || stick !== null) return;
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
    if (!room) return;
    // A focused header control owns its activation. A keyboard press on
    // 音效 must never double as a weapon selection or a dialogue reply.
    if ((e.code === 'Enter' || e.code === 'Space') &&
        (document.activeElement === $('mute') || document.activeElement === $('pause'))) {
        e.preventDefault();
        if (!e.repeat) document.activeElement.click();
        return;
    }
    const bit = keys[e.code];
    if (bit || e.code === 'Enter') e.preventDefault();
    if (e.repeat) return;
    if (mode!=='play' && (e.code === 'Enter' || e.code === 'Space')
        && $('modal').contains(document.activeElement) && document.activeElement.matches('button')) {
        document.activeElement.click();
        return;
    }
    if (confirmingExit() && (e.code==='Escape'||e.code==='KeyP')) return $('go').click();
    if (mode === 'guide' && (e.code === 'Escape' || e.code === 'KeyP')) return pauseMenu();
    if (mode === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) return show('play');
    if (mode === 'play') {
        if (e.code === 'Escape' || e.code === 'KeyP') pause();
        else if (exploring() && (bit === A || e.code === 'Enter')) interact();
        else if(chapter&&directionKeys[e.code]){
            releasedAim=0;
            arrowAim|=directionKeys[e.code];
        }
        else if(chapter&&e.code==='KeyE')order|=1;
        else if(chapter&&e.code==='KeyR')order|=2;
        else if (bit) {
            pressedKeys.add(e.code);
            keyboard |= bit;
            taps |= bit;
        }
    } else if (mode === 'choice') {
        const pick = {Digit1:'frost', Digit2:'bolt', Digit3:'breaker', Digit4:'blade',
            ArrowLeft:'frost', ArrowRight:'bolt', Enter:'frost', Escape:'plain'}[e.code];
        if (pick) choose(pick);
    } else if (chapter && mode === 'loss' && ['Digit1','Digit2'].includes(e.code)) {
        // The attack shortcut means retry. Starting over requires an explicit choice.
        if (e.code === 'Digit1') $('go').click();
    } else if ((mode==='duel'||trial&&['win','loss'].includes(mode))&&['Digit1','Digit2'].includes(e.code)) {
        towerRun(Number(e.code==='Digit2'));
    } else if (['start','win','loss'].includes(mode) && ['Digit1','Digit2'].includes(e.code)) {
        begin(Number(e.code === 'Digit2'));
    } else if (e.code === 'Enter' || e.code === 'Space') $('go')?.click();
};
onkeyup = e => {
    // Two physical keys may own the same action (D and Right, Space and 1).
    if (pressedKeys.delete(e.code)) {
        keyboard = 0;
        for (const code of pressedKeys) keyboard |= keys[code];
    }
    const direction=directionKeys[e.code];
    if (direction && (arrowAim&direction)) {
        // Keyup can arrive after Space/E but before the 30 Hz sample.
        // Keep both axes of a diagonal when the keys lift together.
        if (!releasedAim && (pendingStrike()||pendingThrow())) releasedAim=arrowAim;
        arrowAim &= ~direction;
    }
};
onblur = pause;
window.addEventListener('pagehide', pause);
document.addEventListener('freeze', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
oncontextmenu = e => e.preventDefault();

const step = 1000 / 30;
function loop(now) {
    acc += Math.min(100, now - prev);
    prev = now;
    while (acc >= step) {
        acc -= step;
        pollController();
        if (mode !== 'play') continue;
        direct();
        let raw = keyboard | taps | (controller?.attack||0);
        for (const b of held.values()) raw |= b;
        // One fresh roll press can land up to two updates early. Never
        // buffer a basic attack or auto-repeat a held roll.
        const cd = read(4);
        if (cd > 1 && cd <= 3) {
            if (taps & D) earlyRoll = true;
            for (const [id, bit] of freshTouches) if (bit === D) rollTouches.add(id);
        }
        freshTouches.clear();
        if (earlyRoll || rollTouches.size) {
            if (cd > 1) raw &= ~D;
            else {
                raw |= D;
                earlyRoll = false;
                rollTouches.clear();
            }
        }
        taps = 0;
        if (exploring()) raw &= ~(A | H);
        const outbound = read(26) === 1;
        const tower = chapter && beat === 8;
        const openWard = tower && read(36);
        const events = w.tick(raw, stick===null?controller?.mx||0:x, stick===null?controller?.my||0:y);
        if (trial && tower) observeTrial();
        const slam = tower && read(39) === 7;
        const opening = tower && read(76)===read(78);
        if(chapter&&bank&&!mute){
            if(read(50)===3)playCue('blade','cord',.32,1.37);
            if(read(52)===2)playCue('cleave','cord',.46,.83);
            if(!opening&&read(53)===7&&read(58))playCue('guard','knot',.43,.80);
            if(read(63)&&read(42)===read(69)&&!read(44))playCue('rustle','warning',.37,.72);
        }
        sound(slam ? events & ~HURT : events);
        if (tower && bank && !mute) {
            if (slam) playCue(read(77)?'fault':'crush','hurt',.71,read(77)?1:.76);
            if (opening)playCue('guard','opening',.43,1.5);
            else if (openWard && read(43)) playCue('guard','ward',.47,1.17);
        }
        if (outbound && read(26) === 2 && bank && !mute) playCue('blade','magic',.35,1.32);
        const s = read(0);
        if (s === 2 || s === 4 || s === 5) {
            show(s === 2 ? 'choice' : s === 4 ? 'win' : 'loss');
            break;
        }
        // Reveal the objective in the same world. Keep interpolation,
        // cooldowns, live effects and the current stick pointer intact.
        if (current()?.fight > 1 && read(3) === 2) {
            beat++;
            if (beat === 9 && bank && !mute) playCue('hearth','beacon',.36,1.38);
        }
        hud();
        // Even after a late browser frame, present contact before the next
        // simulation step can move the blade away. Carry forward spare time.
        if (slam || opening || (events & (HIT | KO))) {
            // Contact pose is already live at alpha zero. Keep feet on
            // their continuous trajectory even on an impact frame.
            paint(Math.min(256, Math.round(256 * acc / step)));
            requestAnimationFrame(loop);
            return;
        }
    }
    if (mode === 'play' && read(0) === 1) paint(Math.round(256 * acc / step));
    requestAnimationFrame(loop);
}

(async () => {
    try {
        room = createRoom(canvas);
        if (!room) throw Error('WebGL');
        canvas.addEventListener('webglcontextlost', e => {
            e.preventDefault();
            // Only GL handles are invalid. Preserve the reactor and any
            // active dialogue/choice DOM, including its original callbacks.
            room = null;
            clearControls();
            pause();
            document.querySelector('main').inert = true;
            $('graphics').textContent = '画面恢复中，进度已保留。';
            $('graphics').hidden = false;
        });
        canvas.addEventListener('webglcontextrestored', () => {
            try {
                room = createRoom(canvas);
                if (!room) throw Error('WebGL unavailable');
                clearControls();
                acc = 0;
                prev = performance.now();
                if (read) paint();
                $('graphics').hidden = true;
                document.querySelector('main').inert = false;
            } catch (error) {
                room = null;
                $('graphics').textContent = '画面恢复失败，请重新加载。';
                console.error(error);
            }
        });
        const bytes = Uint8Array.from(atob('EMBED_HERE'), c => c.charCodeAt(0));
        // Decode each still once before admitting input. Location changes
        // then only select a layer, including the return from the beacon.
        const images=Array.from(document.images, image=>image.decode());
        w = (await WebAssembly.instantiate(bytes, {})).instance.exports;
        await Promise.all(images);
        w._initialize();
        if (!w.boot()) throw Error('sprites');
        w.motion(quiet.matches);
        quiet.addEventListener?.('change', () => w.motion(quiet.matches));
        w.start();
        if (chapter) w.travel(0,0);
        read = w.readout;
        show('start');
        requestAnimationFrame(loop);
    } catch (e) {
        $('modal').textContent = room ? '游戏未能加载，请重新打开。'
            : '此浏览器无法启动 WebGL 3D，请用支持 WebGL 的 Safari 打开。';
        console.error(e);
    }
})();
