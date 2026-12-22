// The reactor folds all hits from a cleave into one event per tick.
// Bake each texture once after a user gesture, including a midrange
// transient so the impact reads on a small speaker without a high ping.
let ac, master, bank, mute = false;
const voices = new Map();
const HIT = 3, KO = 4, HURT = 32, DEATH = 64, POTION = 256, PHYSICAL = 32768;
const COLD = 131072, LIGHTNING = 262144;
const BREAK = 65536, THROW = 1048576;

function texture(kind, seconds) {
    const rate = ac.sampleRate;
    const buffer = ac.createBuffer(1, Math.ceil(seconds * rate), rate);
    const out = buffer.getChannelData(0);
    let low = 0, mid = 0, phase = 0;
    for (let i = 0; i < out.length; i++) {
        const t = i / rate, u = t / seconds, noise = 2 * Math.random() - 1;
        low += (noise - low) * .055;
        mid += (noise - mid) * .32;
        const air = mid - low;
        let sample;
        if (kind === 'cleave') {
            sample = (low * .45 + air * .16) * Math.sin(Math.PI * u) ** 2;
        } else if (kind === 'fault') {
            phase += 2*Math.PI*(56+125*Math.exp(-36*t))/rate;
            const grit=(.7*air+.28*noise)*Math.exp(-45*t);
            sample=grit+(.57*Math.sin(phase)+.32*Math.sin(phase*2.7)+1.2*low)*Math.exp(-11*t);
        } else if (kind === 'crush') {
            phase += 2 * Math.PI * (67 + 156 * Math.exp(-44*t)) / rate;
            const strike = (.55*noise + .5*air) * Math.exp(-t*90);
            sample = strike + (.6*Math.sin(phase) + .37*Math.sin(phase*2.9) + .84*low) * Math.exp(-t*16);
        } else if (kind === 'swing') {
            sample = air * .28 * Math.sin(Math.PI * u) ** 2;
        } else if (kind === 'impact' || kind === 'hurt') {
            phase += 2 * Math.PI * (82 + 120 * Math.exp(-t * 36)) / rate;
            const body = (.44 * Math.sin(phase) + .22 * Math.sin(phase * 2.22)) * Math.exp(-t * 23);
            const crack = (.44 * air + .28 * noise) * Math.exp(-t * 84);
            const knock = .20 * Math.sin(phase * 3.7) * Math.exp(-t * 52);
            sample = body + .85 * low * Math.exp(-t * 16) + (kind === 'impact' ? crack + knock : 0);
        } else if (kind === 'break') {
            // A descending low drum underneath the existing impact.
            phase += 2 * Math.PI * (63 + 96 * Math.exp(-t * 28)) / rate;
            sample = (.46 * Math.sin(phase) + .30 * Math.sin(phase * 2.7)
                + .55 * low + .23 * air) * Math.exp(-t * 12);
        } else if (kind === 'blade') {
            // A short spinning air texture, without a pitched oscillator.
            sample = (.76 * air + .32 * low) * Math.sin(Math.PI * u) * (.65 + .35 * Math.cos(46 * u));
        } else if (kind === 'thunder') {
            // Lightning's dry crack precedes the lower rolling tail.
            phase += 2*Math.PI*(58+121*Math.exp(-26*t))/rate;
            const roll = .18*Math.sin(phase)+.12*Math.sin(phase*2.54)+1.28*low;
            sample = (.7*noise+.35*air)*Math.exp(-60*t) + roll*(1-u)**2;
        } else if (kind === 'ice') {
            const grain = Math.exp(-42*(t%.047));
            sample = (air*.72+noise*.12)*grain*(1-u)+.25*low*(1-u)**2;
        } else if (kind === 'guard') {
            phase += 2*Math.PI*(157+64*Math.exp(-48*t))/rate;
            sample = (1.1*low+.4*Math.sin(phase)+.24*Math.sin(phase*3.08))*Math.exp(-10*t);
        } else if (kind === 'fallen') {
            // Collapsing shell, two short stone contacts and the ember tail.
            phase += 2*Math.PI*(64+171*Math.exp(-27*t))/rate;
            const fragments = Math.exp(-60*Math.abs(t-.073)) + .58*Math.exp(-50*Math.abs(t-.14));
            const tail = Math.sin(2*Math.PI*397*t)+.54*Math.sin(2*Math.PI*603*t);
            sample = (.65*Math.sin(phase)+1.4*low)*Math.exp(-10*t)
                + fragments*(air*.52+low) + .11*tail*Math.sin(Math.PI*u)*(1-u);
        } else if (kind === 'hearth') {
            sample = (.28*Math.sin(t*2*Math.PI*293.66)+.16*Math.sin(t*2*Math.PI*440)+.12*air)
                * Math.exp(-5*t)*Math.min(1,t*50);
        } else {
            sample = low * .38 * Math.sin(Math.PI * u) * (1 - u);
        }
        out[i] = Math.tanh(sample) * Math.min(1, t * 1100, (seconds - t) * 100);
    }
    if (kind === 'impact' || kind === 'crush' || kind === 'fault') {
        // Match impact energy across randomized attacks and sample rates.
        // Only the short crest approaches the soft ceiling; the master
        // limiter still handles simultaneous damage and rune events.
        let energy = 0;
        for (const v of out) energy += v * v;
        const scale = .17 / Math.sqrt(energy / out.length);
        for (let i = 0; i < out.length; i++) {
            const v = out[i] * scale;
            out[i] = Math.abs(v) < .75 ? v :
                Math.sign(v) * (.75 + .19 * Math.tanh((Math.abs(v) - .75) / .19));
        }
    }
    return buffer;
}

function unlock() {
    try {
        if (!ac) {
            ac = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'});
            master = ac.createGain();
            master.gain.value = mute ? 0 : .8;
            // Smooth saturation is transparent below 70% of full scale.
            // A simultaneous rune, cleave and incoming blow cannot clip.
            const limiter = ac.createWaveShaper();
            limiter.curve = Float32Array.from({length: 2049}, (_, i) => {
                const x = i / 1024 - 1;
                return Math.abs(x) < .7 ? x :
                    Math.sign(x) * (.7 + .26 * Math.tanh((Math.abs(x) - .7) / .26));
            });
            master.connect(limiter).connect(ac.destination);
            bank = {
                swing: texture('swing', .125), impact: texture('impact', .145),
                cleave: texture('cleave', .19), crush: texture('crush', .29),
                hurt: texture('hurt', .20), thunder: texture('thunder', .46),
                ice: texture('ice', .25), rustle: texture('rustle', .18),
                guard: texture('guard', .36), hearth: texture('hearth', .76),
                fallen: texture('fallen', .43),
                fault: texture('fault', .36),
                break: texture('break', .26), blade: texture('blade', .32)
            };
        }
        if (ac.state !== 'running') ac.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
}

function playCue(name, lane, volume, pitch = 1) {
    const now = ac.currentTime;
    const prior = voices.get(lane);
    if (prior) {
        prior.gain.gain.setTargetAtTime(0, now, .002);
        prior.source.stop(now + .01);
    }
    const source = ac.createBufferSource(), gain = ac.createGain();
    source.buffer = bank[name];
    source.playbackRate.value = pitch * (.97 + Math.random() * .06);
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    const voice = {source, gain};
    voices.set(lane, voice);
    source.onended = () => {
        if (voices.get(lane) === voice) voices.delete(lane);
    };
    source.start(now);
}

function sound(bits) {
    if (!bank || mute || !bits) return;
    // The dodge also uses PHYSICAL. Only an actual attack starts a swing.
    const broad = read(27) && (bits & PHYSICAL);
    const special = (bits & HIT) && (bits & PHYSICAL) && read(35);
    if ((bits & PHYSICAL) && !read(12))
        playCue(special===1 ? 'blade' : broad ? 'cleave' : 'swing', 'air',
            special ? .46 : bits & HIT ? .22 : .46, special===1 ? 1.45 : special===2 ? .76 : 1);
    // One KO voice per tick, even when a single sweep drops two foes.
    if (bits & KO) playCue('fallen','finish',.78,broad?.9:1);
    if (bits & HIT) playCue(broad ? 'crush' : 'impact', 'blade', bits & KO ? .49 : broad ? .92 : .79,
        special===2 ? .76 : special===1 ? 1.25 : broad ? 1 : read(28) ? 1.13 : 1);
    if (bits & (HURT | DEATH)) playCue('hurt', 'hurt', .41);
    if (bits & BREAK) playCue(read(24) ? 'guard' : 'break', 'magic', .66);
    else if (bits & THROW) playCue('blade', 'magic', .53);
    else if (bits & LIGHTNING) playCue('thunder', 'magic', .76);
    else if (bits & COLD) playCue('ice', 'magic', .62);
    else if (bits & POTION) playCue('rustle', 'magic', .4);
}

$('mute').onclick = () => {
    mute = !mute;
    $('mute').textContent = mute ? '静音' : '音效';
    if (!mute) unlock();
    if (master) master.gain.setTargetAtTime(mute ? 0 : .8, ac.currentTime, .005);
};
