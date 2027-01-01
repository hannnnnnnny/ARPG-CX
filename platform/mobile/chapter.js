// One linear journey. Only a new press in reach can talk, take or travel.
// Each destination is in the same ground coordinates as the WASM hero.
const journey = [
    {place:'驿站', goal:'与守灯人阿禾交谈', point:[112,104], verb:'交谈',
        speaker:'守灯人 · 阿禾', line:'北塔的灯灭了。我弟弟小满还在送信。<br>他怕黑，你能替我去河边找根灯芯吗？', reply:'我带他回来'},
    {place:'驿站', goal:'穿过灯门去北坡', point:[247,104], verb:'出门'},
    {place:'北坡', goal:'赶走拦路的灰骸', fight:1},
    {place:'渡口', goal:'夺回邮袋', fight:2},
    {place:'渡口', goal:'检查邮袋', point:[227,76], verb:'翻找',
        speaker:'一封没封口的信', line:'「姐，灯芯我换好啦，旧的还够用一回。<br>别等我吃饭，汤凉了就不好喝了。」', reply:'带上旧灯芯'},
    {place:'渡口', goal:'过桥去找小满', landmark:1, point:[244,134], verb:'过桥'},
    {place:'风桥', goal:'突破桥上的石卫', fight:3},
    {place:'风桥', goal:'登上北塔', point:[66,104], verb:'登塔'},
    {place:'北塔', goal:'击退吞火守卫', fight:4},
    {place:'北塔', goal:'给灯座换上旧灯芯', point:[160,68], verb:'点灯'},
    {place:'北塔', goal:'灯亮了！找小满交谈', landmark:2, point:[229,111], verb:'交谈',
        speaker:'送信人 · 小满', line:'我看见灯了！刚才我把灯芯分给了山下的人。<br>你看，桥那头也有人给我们点灯。', reply:'一起回驿站'},
    {place:'驿站', goal:'到炉边的空凳旁', point:[138,88], verb:'围坐'}
];
const chapter = !new URLSearchParams(location.search).has('practice');
document.body.classList.toggle('chapter',chapter);
let beat = 0, checkpoint = 0, stepMode = false, trial = false;
function changeCord(){
    stepMode=!stepMode;
    // Only change the cord option on the last named checkpoint. At
    // beat zero the new run has not earned its first checkpoint yet.
    if(mode==='pause' && remember && beat && !trial) {
        saveStop(true);
        label($('saveStatus'),saveStatus());
    }
    label($('cord'),stepMode?'跃灯 · 人冲到灯边 ⇄':'收索 · 拉敌到身前 ⇄');
}
function cordButton(){
    $('modal').insertAdjacentHTML('beforeend','<button id=cord></button>');
    label($('cord'),stepMode?'跃灯 · 人冲到灯边 ⇄':'收索 · 拉敌到身前 ⇄');
    activate('cord',changeCord);
}
function backHome(){
    trial=stepMode=remember=saveFailed=false;
    heavy=beat=checkpoint=0;
    w.start(0);
    w.travel(0,0);
    show('start');
}
// Trial-only, latched at the simulation event. Opening time expires
// before the result panel, and a player can wait indefinitely to settle.
let trialFinish=0,trialLane='';
function observeTrial(){
    if(read(76)===read(78)) trialLane=read(70)?'evade':'interrupt';
    else if(read(39)===7&&read(77)) trialLane='hit';
    if(read(74)&&!trialFinish)trialFinish=read(14);
}
function towerRun(weapon,action=0){
    if(!w.spar(weapon,action))return;
    unlock();
    trial=true;
    trialFinish=0;
    trialLane='';
    remember=saveFailed=false;
    heavy=weapon;
    equip(weapon);
    beat=checkpoint=8;
    show('play');
}
function towerMenu(){
    $('modal').innerHTML='<h2>北塔试招</h2><p>拖动普攻瞄准 · 投灯后按第二招<br>点击下方切换灯索效果，再选武器</p>';
    cordButton();
    $('modal').insertAdjacentHTML('beforeend','<div class="arms run"><button id=go>双刃 · 环斩</button>'+
        '<button id=cleaver>重刃 · 震退</button></div><button id=back>返回第一章</button>');
    activate('go',()=>towerRun(0));
    activate('cleaver',()=>towerRun(1));
    activate('back',backHome);
}
function trialResult(win){
    const note={
        interrupt:'打断裂地 · 下次趁青环亮起贴身追击',
        evade:'避开裂地 · 下次试用第二招打断',
        hit:'裂地命中你 · 下次横移出红线',
    }[trialLane] || (read(43)?'拾取灯盾 · 试试投灯后接第二招':
        '击退 '+read(3)+' 名敌人 · 下次开场向右取灯盾');
    panel(win?'北塔已解围':'重整旗鼓',weapons[heavy]+' · '+(stepMode?'跃灯':'收索')+' · '+
        (read(75)?'广灯 · ':'')+((trialFinish||read(14))/30).toFixed(1)+' 秒<br><strong>'+note+'</strong>',
        win?'普通再战':'原装备重试',()=>towerRun(heavy,win?0:2));
    if(win&&read(74)){
        $('go').insertAdjacentHTML('afterend',
            '<button id=wide>广灯再战 · 灯圈扩大，能同时牵住两敌</button>');
        activate('wide',()=>towerRun(heavy,1));
    }
    $('modal').insertAdjacentHTML('beforeend','<div class=saves><button id=swap>换招换武器</button><button id=back>返回第一章</button></div>');
    activate('swap',()=>show('duel'));
    activate('back',backHome);
}
const current = () => chapter ? journey[beat] : null;
// Checkpoints contain only named journey boundaries. An uninterrupted clear
// never touches synchronous storage. Only opted-in runs save at a boundary
// or update the lamp option on a deliberate pause-menu change.
const saveKey = 'draemvorn.chapter1.v1';
const stops = [1,2,3,5,6,8,10,11];
let remember = false, saveFailed = false;
// Compare the original bytes, including fields written by a newer build.
// Only a checked, valid slot or a known empty origin can be written.
let slotVersion;
function readStop(observe=false) {
    if (!chapter) return null;
    if(observe)slotVersion=undefined;
    try {
        const raw = localStorage.getItem(saveKey);
        if(raw===null && observe)slotVersion=null;
        if (!raw || raw.length > 160) return null;
        const s = JSON.parse(raw);
        if (s?.version !== 1 || (s.step!==undefined && s.step!==true) || !stops.includes(s.beat) || ![0,1].includes(s.heavy)
            || ![0,1,2].includes(s.style) || ![0,5,7].includes(s.rune)
            || (s.rune && s.style) || (s.beat < 3 && (s.rune || s.style))) return null;
        if(observe)slotVersion=raw;
        return s;
    } catch {
        return null;
    }
}
function saveStatus(){
    return saveFailed==='changed' ? '记录已更新，本局继续但不再覆盖' :
        saveFailed ? '本机无法保存，可继续本局' : remember ? '本机续玩已开启' : '';
}
function saveStop(optionOnly=false) {
    if (!chapter || !remember || (!optionOnly&&!stops.includes(beat))) return;
    try {
        if(slotVersion===undefined)throw Error('Unknown save slot');
        if(localStorage.getItem(saveKey)!==slotVersion){
            remember=false;
            saveFailed='changed';
            return;
        }
        const data=optionOnly ? JSON.parse(slotVersion) :
            {version:1, beat, heavy, style:read(18), rune:read(6)};
        if(stepMode)data.step=true;
        else delete data.step;
        const next=JSON.stringify(data);
        localStorage.setItem(saveKey,next);
        slotVersion=next;
    } catch {
        remember = false;
        saveFailed = true;
    }
}
// A title can stay open while another tab clears a fight. Rebuild
// its buttons and retire any pointer captured on an older offer.
window.addEventListener('storage',e=>{
    if(!chapter || (e.key!==saveKey && e.key!==null))return;
    if(mode==='leave'||mode==='leaveLoss'){
        // A changed checkpoint invalidates an already focused confirmation.
        // Refresh only the prompt, without adopting the new slot's bytes.
        if(remember&&beat)show(mode);
        return;
    }
    if(mode!=='start')return;
    try{
        if(e.storageArea!==localStorage || slotVersion===localStorage.getItem(saveKey))return;
    }catch{ /* Refresh the title without offering a now-inaccessible slot. */ }
    show('start');
});
// Read-only at every prompt. Never adopt another tab's write permission.
function exitNote() {
    if(!remember||!beat)return '本局未保存，退出后本局进度会丢失。';
    const stop=readStop();
    try{
        if(!stop||localStorage.getItem(saveKey)!==slotVersion)
            return '本机记录已更改或不可用，本局未保存。';
    }catch{return '无法读取记录，本局未保存。'}
    const j=journey[stop.beat];
    return '已记录至'+j.place+' · '+(j.verb||'战斗')+'，不保留当前战况。';
}
function exitPanel(retry,fromLoss) {
    const note=current().place+' · 保留武器和战法，满血重新开始这场战斗。';
    const summary=retry?note:exitNote();
    panel(retry?'重试本战？':'返回标题？',summary,'留在本局',()=>show(fromLoss?'loss':'pause'));
    $('modal').insertAdjacentHTML('beforeend','<button id=confirm>'+(retry?'重试本战':'退出本局')+'</button>');
    activate('confirm',retry?()=>{
        // The same encounter, without a new checkpoint or a write to storage.
        w.travel(current().fight,0);
        show('play');
    }:()=>{
        // The storage notification can arrive later than a button press.
        if(exitNote()!==summary)return show(mode);
        backHome();
    });
    $('go').focus({preventScroll:true});
}

function offerResume() {
    const stop = readStop(true);
    const modal = $('modal');
    // Keep tab order and the controller's first action in visual order.
    modal.querySelector('p').remove();
    modal.insertAdjacentHTML('beforeend','<button id=trial>北塔试招　›</button>');
    activate('trial',()=>show('duel'));
    modal.insertAdjacentHTML('beforeend', '<div class=saves>' +
        (stop ? '<button id=resume></button>' : '') +
        '<button id=remember aria-pressed="false"></button></div>');
    if(slotVersion===undefined){
        $('remember').disabled=true;
        label($('remember'),'记录不可用 · 本局不覆盖');
        return;
    }
    const update = on => {
        $('remember').setAttribute('aria-pressed', String(on));
        label($('remember'), (on ? '✓ ' : '○ ') + (stop ? '新局覆盖记录' : '本机记住章节进度'));
    };
    update(false);
    activate('remember', () => update($('remember').getAttribute('aria-pressed') !== 'true'));
    if (!stop) return;
    const path = stop.rune === 5 ? '霜冻' : stop.rune === 7 ? '雷击' : paths[stop.style];
    const next=journey[stop.beat], details=document.createElement('small');
    label($('resume'),'继续 · '+next.place+' · '+(next.verb||'战斗'));
    label(details,weapons[stop.heavy]+(stop.beat>=3?' · '+path:'')+
        ' · '+(stop.step?'跃灯':'收索'));
    $('resume').append(details);
    activate('resume', () => resumeStop(stop));
}

function resumeStop(s) {
    unlock();
    const place=journey[s.beat];
    if (!w.resume_room(s.heavy, place.fight || 0, s.style, s.rune, place.landmark || 0)) return;
    beat = checkpoint = s.beat;
    heavy = s.heavy;
    stepMode=!!s.step;
    trial=false;
    remember = true;
    equip(heavy);
    show('play');
    sound(POTION);
}

function enter(next, stay = false) {
    beat = next;
    const j = current();
    if (j.fight) checkpoint = next;
    w.travel(j.fight || 0, +stay);
    saveStop();
    show('play');
    if ((next===10 || next===11) && bank && !mute) playCue('hearth','magic',.57,next===11?1.25:1);
    else sound(POTION);
}

function nearPoint() {
    const point = current()?.point;
    return point && Math.hypot(read(8)-point[0],read(9)-point[1]) <= 31;
}
const earnedPath = () => chapter && beat === 2 && read(3) === 1;
const exploring = () => !!current()?.point || earnedPath();

function bearing(x,y) {
    const dx=x-read(8),dy=y-read(9);
    const horizontal=Math.abs(dx)*2>Math.abs(dy)?(dx>0?'右':'左'):'';
    const vertical=Math.abs(dy)*2>Math.abs(dx)?(dy>0?'下':'上'):'';
    return horizontal+vertical;
}

function journeyHint(j) {
    if(!j?.point)return j?.goal;
    if(nearPoint())return j.goal+' · 「'+j.verb+'」';
    return '向'+bearing(...j.point)+'走 · '+j.goal;
}

function interact() {
    if (mode === 'play' && earnedPath()) {
        if (w.claim()) show('choice');
        return;
    }
    if (trial && mode==='play' && beat===9) return show('win');
    if (mode !== 'play' || !nearPoint()) return;
    const j = current();
    if (j.speaker) {
        show('talk');
        panel(j.speaker, j.line, j.reply, () => enter(beat+1, beat !== 10));
    } else if (beat === 11) show('win');
    else enter(beat+1, beat === 9);
}

function chapterControls() {
    const j = current(), explore = exploring(), reward = earnedPath();
    if ($('atk').hidden !== explore) {
        $('heal').hidden = $('atk').hidden = explore;
        $('use').hidden = !explore;
    }
    $('controls').classList.toggle('fighting',!explore);
    $('throw').hidden=$('pulse').hidden=explore;
    const counter=beat===8&&!!read(63)&&!!read(86)&&!!read(87);
    $('pulse').classList.toggle('counter',counter);
    if(trial && beat===9){
        $('use').disabled=false;
        label($('use'),'结算');
        label($('kills'),'北塔 · 胜利');
        label($('hint'),'试招完成 · 点结算再战或换招');
        return;
    }
    if (explore) {
        const far = !reward && !nearPoint();
        if ($('use').disabled !== far) $('use').disabled = far;
        label($('use'), reward ? '选战法' : $('use').disabled ? '靠近' : j.verb);
    }
    label($('kills'), j.place + ' · ' + (reward ? '已解围' : j.fight ? '战斗' : nearPoint() ? j.verb : '寻路'));
    if (mode !== 'play') return;
    if (saveFailed && read(14) < 45) label($('kills'), saveFailed==='changed'?'记录已更新 · 本局不覆盖':'未能保存');
    if (reward) return label($('hint'), '北坡已安全 · 点「选战法」前往渡口');
    if (explore) return label($('hint'),journeyHint(j));
    // Life decrements before input resolves. At one tick only a local pulse remains.
    const life=read(51), flight=read(50);
    const linked=flight || life>1;
    if(linked && !read(49)){
        const remaining=flight?1:(life-1)/95;
        $('pulse').style.setProperty('--remaining',remaining*360+'deg');
    }
    for(const [id,key,text] of [['throw',48,'投灯'],['pulse',49,linked?(stepMode?'跃灯':'收索'):'震断']]){
        const el=$(id),cool=read(key);
        el.classList.toggle('cool',!!cool);
        el.classList.toggle('armed',id==='pulse'&&!!linked&&!cool);
        label(el.lastElementChild,cool?cooldownText(cool):text);
    }
    const links=read(34), loaded=links===(heavy?1:2);
    label($('atk').lastElementChild, heavy ? (loaded?'震退':'横扫') : (loaded?'环斩':links?'再斩':'连斩'));
    if ($('atk').classList.contains('charged') !== loaded) $('atk').classList.toggle('charged', loaded);
    const chain=read(84);
    $('atk').classList.toggle('timed',!!chain);
    if(chain)$('atk').style.setProperty('--chain',chain+'deg');
    const weaponHint = heavy ? (loaded?'已蓄势 · 再击打断':'按住横扫 · 首击蓄势') :
        (loaded?'贴近 · 下击环斩':'按住连击 · 第三击环斩');
    if (beat===8) {
        const circles=read(94);
        // A sabre strike can still land while the sentinel is stunned,
        // frozen or missing the player. Keep the live lane response first.
        if(circles===3)return label($('hint'),'双圈重叠 · 走出大红圈和小红圈');
        if((circles&1)&&(!read(63)||read(44)||!read(86)))
            return label($('hint'),'刀锋逼近 · 走出小红圈');
        if (read(44)) return label($('hint'),'守卫被冻结 · 趁机进攻');
        if (read(76)) return label($('hint'),'守卫露出破绽 · 趁青环反击');
        if (read(63)&&!read(86)) return label($('hint'),'已离开裂地红线 · 落地后反攻');
        if (read(63)) return label($('hint'),!counter?'裂地 · 侧移出红线':
            '裂地 · 侧移或按「'+(linked?(stepMode?'跃灯':'收索'):'震断')+'」打断');
        if (read(42)) return label($('hint'),circles&2?'守卫蓄力 · 走出大红圈再反击':
            '已离开大红圈 · 落地后反击');
        if (read(39)) return label($('hint'),read(77)?'裂地命中 · 拉开距离':'重击落地 · 趁机反击');
        if (linked&&!read(49)) return label($('hint'),stepMode?'点跃灯 · 冲向灯心并打断':'点收索 · 把灯圈中的敌人拉近');
        if (trial&&read(14)<40&&!read(48)) return label($('hint'),'拖动普攻瞄准 · 投灯后接'+(stepMode?'跃灯':'收索'));
        if (read(36)) return label($('hint'),'灯盾 · 向'+bearing(read(37),read(38))+'踏入青环');
        if (read(24)) return label($('hint'),read(89)?'双盾叠加 · 趁机追击':'护盾生效 · 靠近守卫连续攻击');
    }
    if (linked&&!read(49)) return label($('hint'),stepMode?'跃灯 · 冲向灯心并打断':'收索 · 拉近灯圈中的敌人');
    if (beat===2&&!read(29))return label($('hint'),'拖动普攻瞄准 · 投灯后接'+(stepMode?'跃灯':'收索'));
    const combat = read(24) ? '打断成功 · 护盾生效' : read(25) ? '破势 · 趁虚追击' :
        read(26) === 2 ? '回刃 · 横移接刀' : read(6) === 7 && read(7) ? '雷击 · 蓄能中' :
        read(6) === 5 && read(7) ? '霜冻 · 蓄能中' : beat===2 || loaded ? weaponHint : '按住攻击 · 躲红圈';
    if(read(18)===1){
        const advice=['','破势 · 靠近至虚线圈内','近击破防 · 打断蓄力可得盾',
                      '趁蓄力出手 · 打断得盾','收招来不及 · 先闪避'][read(82)];
        if(advice)return label($('hint'),advice);
    }
    label($('hint'), j.goal + '　' + combat);
}

function chapterResult(win) {
    if (win) {
        panel('第一章 · 灯火相传', '阿禾端来第三只碗。「汤一直热着呢。」<br>' +
            weapons[heavy] + ' · ' + buildName() + '　◆　小满平安到家', '重走归途', () => begin(heavy));
    } else {
        panel('灯还在等你', current().place + ' · 满血重试，保留战法', '重试此处', () => enter(checkpoint));
    }
    $('modal').insertAdjacentHTML('beforeend', '<button id=swap>换' + weapons[1-heavy] + '从头开始</button>');
    activate('swap', () => begin(1-heavy));
    $('modal').insertAdjacentHTML('beforeend','<button id=leave>返回标题</button>');
    // A defeat can still have an unsaved retry point. A completed supper
    // has no remaining live encounter to abandon.
    activate('leave',win?backHome:()=>show('leaveLoss'));
}
