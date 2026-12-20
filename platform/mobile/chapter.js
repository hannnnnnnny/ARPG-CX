// One linear journey. Only a new press in reach can talk, take or travel.
// Each destination is in the same ground coordinates as the WASM hero.
const journey = [
    {place:'驿站', goal:'与守灯人阿禾交谈', point:[112,104], verb:'交谈',
        speaker:'守灯人 · 阿禾', line:'北塔的灯灭了。我弟弟小满还在送信。<br>他怕黑，你能替我去河边找根灯芯吗？', reply:'我带他回来'},
    {place:'驿站', goal:'向右走到门前 · 去北坡', point:[247,104], verb:'出门'},
    {place:'北坡', goal:'赶走拦路的灰骸', fight:1},
    {place:'渡口', goal:'夺回邮袋', fight:2},
    {place:'渡口', goal:'去右上方检查邮袋', point:[227,76], verb:'翻找',
        speaker:'一封没封口的信', line:'「姐，灯芯我换好啦，旧的还够用一回。<br>别等我吃饭，汤凉了就不好喝了。」', reply:'带上旧灯芯'},
    {place:'渡口', goal:'右下方上桥 · 去找小满', point:[244,134], verb:'过桥'},
    {place:'风桥', goal:'突破桥上的石卫', fight:3},
    {place:'风桥', goal:'往左走 · 登上北塔', point:[66,104], verb:'登塔'},
    {place:'北塔', goal:'击退吞火的守卫', fight:4},
    {place:'北塔', goal:'走近上方的灯座 · 换上旧灯芯', point:[160,68], verb:'点灯'},
    {place:'北塔', goal:'灯亮了！去右边接小满', point:[229,111], verb:'交谈',
        speaker:'送信人 · 小满', line:'我看见灯了！刚才我把灯芯分给了山下的人。<br>你看，桥那头也有人给我们点灯。', reply:'一起回驿站'},
    {place:'驿站', goal:'回到炉火旁', point:[112,104], verb:'围坐'}
];
const chapter = !new URLSearchParams(location.search).has('practice');
let beat = 0, checkpoint = 0;
const current = () => chapter ? journey[beat] : null;
function enter(next, stay = false) {
    beat = next;
    const j = current();
    if (j.fight) checkpoint = next;
    w.travel(j.fight || 0, +stay);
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

function interact() {
    if (mode === 'play' && earnedPath()) {
        if (w.claim()) show('choice');
        return;
    }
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
    if (explore) {
        const far = !reward && !nearPoint();
        if ($('use').disabled !== far) $('use').disabled = far;
        label($('use'), reward ? '选战法' : $('use').disabled ? '靠近' : j.verb);
    }
    label($('kills'), j.place + ' · ' + (reward ? '已解围' : j.fight ? '战斗' : nearPoint() ? j.verb : '寻路'));
    if (mode !== 'play') return;
    if (reward) return label($('hint'), '北坡已安全 · 点「选战法」前往渡口');
    if (explore) return label($('hint'),j.goal);
    const links=read(34), loaded=links===(heavy?1:2);
    label($('atk').lastElementChild, heavy ? (loaded?'震退':'横扫') : (loaded?'环斩':links?'再斩':'连斩'));
    if ($('atk').classList.contains('charged') !== loaded) $('atk').classList.toggle('charged', loaded);
    const weaponHint = heavy ? (loaded?'已蓄势 · 再击打断':'按住横扫 · 首击蓄势') :
        (loaded?'贴近 · 下击环斩':'按住连击 · 第三击环斩');
    const combat = read(24) ? '打断成功 · 护盾生效' : read(25) ? '破势 · 趁虚追击' :
        read(26) === 2 ? '回刃 · 横移接刀' : read(6) === 7 && read(7) ? '雷击 · 蓄能中' :
        read(6) === 5 && read(7) ? '霜冻 · 蓄能中' : beat===2 || loaded ? weaponHint : '按住攻击 · 躲红圈';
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
}
