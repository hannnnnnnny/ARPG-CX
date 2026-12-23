// Use the same touch page, clock and Web Audio probe as cord.cjs.
// MOTION=1 node tests/mobile/cord.cjs
const assert=require('node:assert/strict');
module.exports=async function motion({page,width,heavy,center,touch,tick,tap,shot}){
    const atk=await center('atk',1),pad=await center('pad',2);
    const up={...pad,y:pad.y-32},right={...atk,x:atk.x+32};
    const [reach,period,pose,air,hit]=heavy?[48,13,10,'cleave','crush']:[38,6,6,'swing','impact'];
    const sample=()=>page.evaluate(()=>{
        const s=sceneView;
        const actors=[];
        for(let i=16;s[i];i+=16)if(s[i]<=3)actors.push([s[i],s[i+4],s[i+14],s[i+15]]);
        return {actors,t:read(14),attack:read(11),hits:read(10),count:read(29),aim:read(45),
            stats:[read(30),read(32),read(33)],x:read(8),y:read(9),weight:read(81),stride:s[15],
            cd:s[13],held:s[14],sound:notes.filter(n=>n[2]===read(14)).map(n=>n[0])};
    });
    for(const manual of [true,false]){
        await tick(3);
        const start=await sample();
        assert.deepEqual(start.stats,[reach,period,pose]);
        assert.deepEqual(start.actors,[[2,0,0,0],[3,0,0,0]]);
        await touch('Start',atk);
        if(manual)await touch('Move',right);
        await tick();
        const miss=await sample();
        assert.equal(miss.attack,5);
        assert.equal(miss.aim,+manual);
        assert(!miss.hits && miss.sound.includes(air) && !miss.sound.includes(hit));
        if(manual)await shot('miss');
        await page.evaluate(()=>{for(let i=0;i<200&&!read(29);i++)window.step()});
        const first=await sample();
        assert.equal(first.count,1);
        assert.equal(first.attack,pose);
        assert(first.hits>0 && first.sound.includes(hit) && first.sound.includes(air));
        assert.equal(first.x,start.x);
        assert.equal(first.y,start.y);
        assert.equal(first.aim,+manual);
        await shot(manual?'directed':'assisted');
        if(manual){
            await touch('Start',right,up);
            await tick(2);
            const moving=await sample();
            assert(moving.y<first.y && moving.weight>0 && moving.attack===pose-2 && moving.aim);
            await shot('follow-through');
            await touch('Cancel');
            await tick(period);
            const rest=await sample();
            assert(!rest.aim && !rest.weight && !rest.attack && rest.count===1);
            await tick(4);
            assert.equal(rest.stride,(await sample()).stride);
            await page.keyboard.press('p');
            await tap('back');
            await tap('trial');
            await tap(heavy?'cleaver':'go');
            continue;
        }
        await tick(period-1);
        const anticipate=await sample();
        assert(anticipate.held && anticipate.cd===1);
        await shot('wind-up');
        await tick();
        const second=await sample();
        assert.equal(second.count,2);
        assert.equal(second.t-first.t,period);
        console.log(width,{manualAndAssist:hit,reach,period,pose,first:first.t,second:second.t});
    }
    await page.evaluate(()=>{for(let i=0;i<500&&!read(63);i++)window.step()});
    assert.equal(await page.evaluate(()=>read(42)),27);
    await touch('End');
    await touch('Start',up);
    await tick(24);
    await touch('End');
    await tick(3);
    const launch=await sample();
    console.log(width,'sidestep',launch);
    assert(launch.actors.some(([kind,wind,release])=>kind===3&&!wind&&release===5));
    assert(launch.sound.includes('guard')&&!launch.sound.includes('fault'));
    assert.deepEqual(await page.evaluate(()=>[read(39),read(76),read(70),trialLane]),[0,18,6,'evade']);
    await shot('sidestep');
    await touch('Start',atk);
    await page.evaluate(()=>{for(let i=0;i<500&&beat===8&&mode==='play';i++)window.step()});
    await touch('End');
    assert.equal(await page.evaluate(()=>beat),9);
    await tap('use');
    assert.match(await page.locator('#modal p').innerText(),/避开裂地/);
    await shot('evaded');
    await tap('go');
    await touch('Start',{...pad,x:pad.x-32});
    await tick(32);
    const wall=await sample();
    await tick(5);
    const blocked=await sample();
    assert(wall.x<60 && wall.x===blocked.x && !blocked.weight && blocked.stride===wall.stride);
    await shot('blocked');
    await touch('End');
    const east={...pad,x:pad.x+32};
    await touch('Start',east,await center('roll',3));
    const roll=await tick(4);
    assert(roll.roll>0 && roll.x>wall.x);
    assert.equal((await sample()).stride,wall.stride);
    await shot('roll');
    await touch('Cancel');
    assert.equal(await page.evaluate(()=>canvas.getContext('webgl').getError()),0);
    console.log(width,'directed, assisted, air, contact, follow-through, stop, sidestep, result PASS');
};
