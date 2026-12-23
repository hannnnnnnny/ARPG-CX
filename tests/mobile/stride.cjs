// Exercise the same pure gait sampler used in the WebGL stream.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};
vm.runInNewContext(fs.readFileSync('platform/mobile/stride.js','utf8'),ctx);
for(const side of [-1,1]){
    const seed=side<0?12:0;
    for(const speed of [.18,.55,1,1.9]){
        for(let dx=0;dx<12;dx+=speed/2){
            const {toe,heel}=ctx.bootPose(seed+dx,side,1,0);
            assert(Math.abs(dx+toe-6)<1e-6);
            assert.equal(heel,0);
        }
    }
    assert(ctx.bootPose(seed+18,side,1,0).heel>4);
    assert.equal(ctx.bootPose(seed+18,side,0,0).heel,0);
    const a=ctx.bootPose(-.3,side,1,0),b=ctx.bootPose(23.7,side,1,0);
    assert(Math.hypot(a.toe-b.toe,a.heel-b.heel)<1e-6);
}
console.log('PASS planted stance across speeds and interpolation, return swing and wrap');
