// Deterministic supplement to the browser suite. Run the actual compiled
// reactor with stationary held attacks and no dodges, potion or edits.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const bytes = fs.readFileSync(path.resolve(__dirname,'../../build/mobile/practice.wasm'));
const w = new WebAssembly.Instance(new WebAssembly.Module(bytes),{}).exports;
w._initialize();
assert.equal(w.boot(),1);
const r = w.readout, tick = (b=0) => w.tick(b,0,0);
for (const heavy of [0,1]) for (const id of [0,1,2,5,7]) {
    w.start(heavy);
    for (let i=0; i<180 && r(0)<2; i++) tick(4096);
    assert.equal(r(0),2);
    tick();
    if (id<3) assert(w.technique(id));
    else {
        if (id===7) tick(2);
        tick(16);
    }
    tick();
    let frozen=0, bolts=0;
    for (let i=0; i<650 && r(0)<4; i++) {
        const sounds=tick(4096);
        if (sounds & 131072) {
            const s=new Float32Array(w.memory.buffer,w.frame(256));
            for (let j=16; s[j]; j+=16)
                if (s[j]<=3 && s[j+7]) frozen++;
        }
        if (sounds & 262144) bolts++;
    }
    assert.equal(r(27),heavy);
    assert.equal(r(18)||r(6),id);
    assert.equal(r(0),4);
    assert.equal(r(3),5);
    if (id===1) assert(r(19));
    if (id===2) assert(r(21)&&r(22));
    if (id===5) assert(frozen);
    if (id===7) assert(bolts);
    console.log(heavy?'cleaver':'twins','choice',id,'tick',r(14),'HP',r(1));
}
