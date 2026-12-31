// Directions are expressed in ground units. Screen Y is foreshortened by
// the fixed camera. Tapping keeps the original assisted targeting.
const skillTouches=new Map();
let pointerAim=null, lastAim=null, order=0, arrowAim=0;
const directionKeys={KeyJ:1,KeyL:2,KeyI:4,KeyK:8};
let controller=null, padButtons=0, blockPad=false;
function resetIntent(){
    pointerAim=lastAim=null;
    skillTouches.clear();
    $('atk').removeAttribute('data-direction');
    order=arrowAim=0;
    blockPad=true;
    if(w)w.lamp(-1,0);
}
function aimPress(e){
    if(!chapter||exploring()||pointerAim)return;
    pointerAim={id:e.pointerId,left:e.clientX,top:e.clientY,dx:0,dy:0};
}
function aimDrag(e){
    const a=pointerAim;
    if(a?.id!==e.pointerId)return;
    const dx=e.clientX-a.left,dy=(e.clientY-a.top)/.8;
    const factor=Math.hypot(dx,dy)>8?100/Math.hypot(dx,dy):0;
    a.dx=Math.round(dx*factor);
    a.dy=Math.round(dy*factor);
    const b=$('atk');
    if(!factor)b.removeAttribute('data-direction');
    else {
        b.dataset.direction='manual';
        b.style.setProperty('--bearing',Math.atan2(e.clientY-a.top,dx)+'rad');
    }
}
function aimRelease(e,cancel){
    if(pointerAim?.id!==e.pointerId)return;
    $('atk').removeAttribute('data-direction');
    if(!cancel && (taps&A))lastAim=pointerAim;
    pointerAim=null;
}
function skillButton(id,code){
    const b=$(id);
    b.onpointerdown=e=>{
        if(mode!=='play'||exploring()||skillTouches.has(code))return;
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        skillTouches.set(code,e.pointerId);
        order|=code;
        b.classList.add('on');
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
        if(e.pointerId!==skillTouches.get(code))return;
        if(e.type!=='pointerup')order&=~code;
        skillTouches.delete(code);
        b.classList.remove('on');
    };
}
skillButton('throw',1);
skillButton('pulse',2);
function axis(x,y){
    const length=Math.hypot(x,y);
    if(length<.19)return [0,0];
    const scale=100/Math.max(1,length);
    return [Math.round(x*scale),Math.round(y*scale)];
}
function pollController(){
    controller=null;
    if(!chapter||!room||!navigator.getGamepads)return;
    let gp;
    try{gp=Array.from(navigator.getGamepads()).find(p=>p?.mapping==='standard');}
    catch{return;}
    if(!gp){padButtons=0;return;}
    const buttons=gp.buttons.reduce((mask,b,i)=>b.pressed?mask|(1<<i):mask,0);
    const edge=buttons&~padButtons;
    padButtons=buttons;
    const [mx,my]=axis(gp.axes[0],gp.axes[1]),[dx,dy]=axis(gp.axes[2],gp.axes[3]);
    if(blockPad){
        if(!buttons&&!mx&&!my&&!dx&&!dy)blockPad=false;
        return;
    }
    if(mode==='pause'&&(edge&512))return show('play');
    if(mode!=='play'){
        const menu=$('modal').querySelectorAll('button:not(:disabled)');
        if(!menu.length)return;
        // A tap or Tab key can change the selection between controller
        // samples. Confirm the actual focused button, never a stale index.
        const selected=Array.prototype.indexOf.call(menu,document.activeElement);
        let index=Math.max(0,selected);
        if(edge&0xf000){
            const delta=edge&0x5000?-1:1;
            index=(index+delta+menu.length)%menu.length;
            menu[index].focus({preventScroll:true});
        }
        if(edge&1)menu[index].click();
        return;
    }
    if(edge&512){pause();return;}
    if((edge&1)&&exploring()){interact();return;}
    if(edge&2)taps|=D;
    if(edge&8)taps|=H;
    if(edge&16)order|=1;
    if(edge&32)order|=2;
    controller={mx,my,dx,dy,attack:buttons&4?A:0};
}
function direct(){
    const a=pointerAim||lastAim;
    const dx=((arrowAim>>1&1)-(arrowAim&1))*100,dy=((arrowAim>>3&1)-(arrowAim>>2&1))*100;
    const manual=a&&(a.dx||a.dy)?a:dx||dy?{dx,dy}:controller;
    if(chapter){
        const active=!exploring();
        w.aim(active?manual?.dx||0:0,active?manual?.dy||0:0);
        // The simulation owns the same short grace period for all input devices.
        w.lamp(active?order:0,+stepMode);
        order=0;
    }
    lastAim=null;
}
