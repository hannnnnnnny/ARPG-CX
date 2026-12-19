// World coordinates are (east, south, elevation) in combat units.
// One cached room and one streamed mesh per frame, both depth tested.
function createRoom(canvas) {
    const gl = canvas.getContext('webgl', {alpha:false, depth:true, antialias:true, powerPreference:'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program, s);
    }
    shader(gl.VERTEX_SHADER, `
        attribute vec3 p, rgb;
        varying lowp vec3 tint;
        void main(){
            vec2 view = mat2(-.8,.6,.6,.8) * vec2(p.y-104.,p.z);
            gl_Position = vec4((p.x-160.)/128., (view.x-6.)/80., -view.y/128., 1.);
            // Two pools of cool window light meet the warm braziers.
            vec2 floorPos = (p.xy-vec2(160.,104.))/vec2(130.,83.);
            float falloff = clamp(1.06-.29*dot(floorPos,floorPos),.53,1.);
            float fire = max(0.,1.-abs(p.y-50.)/36.) *
                         max(0.,1.-abs(mod(abs(p.x-160.)-5.,56.)-28.)/26.);
            tint = rgb * mix(falloff,1.,clamp(p.z*.12,0.,1.)) + vec3(.19,.073,.024)*fire;
        }`);
    shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying lowp vec3 tint;
        void main(){gl_FragColor=vec4(tint,1.);}`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(.035,.04,.078,1);
    const pos=gl.getAttribLocation(program,'p'), color=gl.getAttribLocation(program,'rgb');
    gl.enableVertexAttribArray(pos);
    gl.enableVertexAttribArray(color);
    const stone=gl.createBuffer(), actors=gl.createBuffer();
    const tau=2*Math.PI, {sin,cos}=Math;
    const data=new Float32Array(6*65536);
    let n=0, ox=0, oz=0, yaw=0, cs=1, sn=0;
    function at(x=0,z=0,angle=0) {
        ox=x; oz=z; yaw=angle; cs=cos(yaw); sn=sin(yaw);
    }
    function vertex(x,z,h,c,l=1) {
        data[n++]=ox+x*cs+z*sn;
        data[n++]=oz+z*cs-x*sn;
        data[n++]=h;
        data[n++]=(c>>16)*l/255;
        data[n++]=(c>>8&255)*l/255;
        data[n++]=(c&255)*l/255;
    }
    // Bevelled and tapered solids. Each side has its own light value.
    function solid(x,z,h,width,depth,height,c,taper=1,sides=4,light=1) {
        const scale=sides===4 ? Math.SQRT1_2 : .5;
        const r=width*scale, d=depth*scale, a0=Math.PI/sides;
        let u=r*cos(a0), v=d*sin(a0);
        for(let i=1;i<=sides;i++){
            const a=a0+tau*i/sides, b=a-a0-yaw;
            const U=r*cos(a), V=d*sin(a);
            const l=light*(.65-.18*cos(b)-.13*sin(b));
            vertex(x+u,z+v,h,c,l); vertex(x+U,z+V,h,c,l); vertex(x+U*taper,z+V*taper,h+height,c,l);
            vertex(x+u,z+v,h,c,l); vertex(x+U*taper,z+V*taper,h+height,c,l); vertex(x+u*taper,z+v*taper,h+height,c,l);
            vertex(x,z,h+height,c,light); vertex(x+u*taper,z+v*taper,h+height,c,light);
            vertex(x+U*taper,z+V*taper,h+height,c,light);
            u=U; v=V;
        }
    }
    function ring(x,z,h,r,width,c,start=0,span=tau,steps=32,fade=0) {
        let u=cos(start),v=sin(start);
        const inner=Math.max(0,r-width);
        for(let i=1;i<=steps;i++){
            const a=start+span*i/steps, U=cos(a),V=sin(a), l=1-fade*(1-i/steps);
            vertex(x+u*r,z+v*r,h,c,l); vertex(x+U*r,z+V*r,h,c,l); vertex(x+U*inner,z+V*inner,h,c,l);
            vertex(x+u*r,z+v*r,h,c,l); vertex(x+U*inner,z+V*inner,h,c,l); vertex(x+u*inner,z+v*inner,h,c,l);
            u=U; v=V;
        }
    }
    function diamond(x,z,h,r,c){
        vertex(x-r,z,h,c);vertex(x,z-r,h,c);vertex(x+r,z,h,c);
        vertex(x-r,z,h,c);vertex(x,z+r,h,c);vertex(x+r,z,h,c);
    }
    const gold=0xf7b760, mint=0x69ffeb, ink=0x111527, iron=0x46526b;
    function crypt(){
        solid(160,104,-10,230,118,9,0x151528);
        for(let i=0;i<14;i++) for(let j=0;j<7;j++){
            const x=56+i*16,z=56+j*16;
            const lit=1.15-.14*Math.abs(i-6.5)/6-.13*Math.abs(j-3)/3;
            const c=[0x3d4253,0x373d51,0x424659,0x383e50,0x3a4054][(i*37+j*23+i*j)%5];
            solid(x,z,-1.2,16,16,1.2,c,.975,4,lit);
        }
        for(const r of [30,34]) ring(160,104,.06,r,.65,0x746454,0,tau,48);
        for(let i=0;i<8;i++){
            const a=i*tau/8;
            diamond(160+32*cos(a),104+32*sin(a),.1,2.4,0xb58b58);
            at(160,104,a);
            diamond(0,15,.08,5,0x595666);
            solid(0,21,.09,.8,13,.08,0x84705a);
        }
        at();
        ring(160,104,.12,9,1.6,0x96805e,0,tau,4);
        diamond(160,104,.14,4,0x746454);
        for(const side of [-1,1]){
            const x=160+side*117;
            for(let j=0;j<8;j++) solid(x,49+16*j,-6,10,15.9,16,0x414459,.93);
            for(let i=0;i<14;i++){
                const z=104+side*61;
                solid(56+16*i,z,-8,15.9,10,side<0?23:10,0x3b3b50,.96);
                solid(56+16*i,z,side<0?15:2,15.7,11,2,0x585970,.9);
            }
            for(const z of [46,104,161]){
                solid(x,z,0,15,15,5,iron,.83);
                solid(x,z,5,11,11,14,0x323448,.85);
                solid(x,z,17,12,12,3,0x836045);
                solid(x,z,20,14,14,4,0x66657a,.78);
                solid(x,z,24,7,7,6,0x3c4059,.05);
            }
            for(const px of [160+side*33,160+side*89]){
                solid(px,43,0,12,14,22,0x505269,.85);
                solid(px,43,21,13,14,3,0x947051,.9);
                solid(px,43,24,11,12,6,0x393845,.2);
                solid(px,51,6,5,5,7,0x472c29,1.4,6);
                solid(px,51,13,5,5,8,0xff692c,.03,6);
                solid(px,53,13,3.5,3.5,5,0xffda77,.05,5);
                for(let j=0;j<3;j++) {
                    const r=12-j*3;
                    ring(px,51,.16,r,2.9,[0x57464a,0x725047,0xa46640][j],0,Math.PI,14);
                }
            }
            solid(160+side*13,45,0,6,12,22,iron);
            for(let i=0;i<3;i++)solid(160+side*(i*31+37),156,.12,10,1,.1,0x9c8159);
        }
        solid(160,46,0,20,5,19,0x151323);
        for(let i=-2;i<=2;i++)solid(160+4*i,49,0,1.2,1.5,18,0x695365);
        solid(160,45,19,35,12,4,0x79604b,.96);
        diamond(160,51,18,3.4,0xffbf65);
    }
    function draw(buffer,count) {
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
        gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
        gl.drawArrays(gl.TRIANGLES,0,count);
    }
    crypt();
    const fixed=n/6;
    gl.bindBuffer(gl.ARRAY_BUFFER,stone);
    gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,n),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,actors);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    function knight(s,t,alpha,still) {
        const x=s[1],z=s[2], heavy=read(27), roll=read(12), attack=read(11);
        const swinging=attack&&!roll&&!s[8], hit=!!s[6];
        const aim=s[5]*tau/64, face=swinging ? Math.PI/2-aim :
            roll ? Math.atan2(s[11],s[12]) : s[9]||s[10] ? Math.atan2(s[9],s[10]) : s[3]*1.12;
        const step=still||!s[4]?0:sin(t*.55);
        const dip=s[8]?8:roll?4:0, lift=Math.abs(step)*.7-dip;
        at(x,z);
        ring(0,0,.26,9,9,ink,0,tau,16);
        ring(0,0,.32,10,1.25,mint);
        if (read(24)) ring(0,0,3,12,1.2,gold);
        at(x,z,face);
        for(const i of [-1,1]){
            solid(2.6*i,step*i*2,0,4,5,6,0x252e47);
            solid(2.6*i,step*i*2,3,4.4,5.4,1,0xb28b5a);
        }
        // A split sea-green mantle, silver pauldrons and a crested visor.
        solid(0,-5,3+lift,14,5,11,0x138696,.58);
        solid(0,-7,3+lift,13,1,1.5,0x5eeadc);
        solid(0,0,5+lift,8,7,9,s[7]&&!still?0xff9172:0x3e7f9a,1.28,6);
        solid(0,0,7+lift,10,8,2,0xc6863b,1,6);
        for(const i of [-1,1]){
            solid(6*i,1,8+lift,4,5,5,0x274355);
            solid(6*i,0,12+lift,6,7,3,gold,.83);
            solid(6*i,0,15+lift,5,6,1.8,0xdae9ff,.7);
        }
        solid(0,0,13+lift,11,10,7,0xc1d8ed,.93,8);
        solid(0,4.2,15+lift,9,2.6,3,ink,.8);
        solid(0,5.6,16+lift,6.6,1,1.2,mint);
        solid(0,0,20+lift,10,9,2,0xf0f4ff,.6,8);
        solid(0,-1,21+lift,2.5,10,4,gold,.84);
        solid(0,-6,21+lift,2.2,6,3,0x23e2d1,.8);
        if(s[8]) return;
        const hand=heavy?1:read(28)?1:-1;
        const phase=swinging?Math.max(0,(hit?read(33):5)-attack+alpha-1):0;
        const half=read(31)*tau/64;
        const swing=hand*half*Math.min(1,phase/(heavy?3:1.7));
        const reach=read(30);
        if(swinging){
            at(x,z);
            // The whole collision sector is marked on contact. The bright
            // edge follows through it without moving the captured aim.
            if(phase<(heavy?4:2.5)) {
                const c=hit?(heavy?0xffb34e:0x84fff6):0x8393aa;
                if(!still) ring(0,0,.48,reach,heavy?1.35:1,c,aim-half,2*half,32);
                if(!still||phase<1) ring(0,0,8,reach,heavy?2.6:1.6,c,
                    aim+swing-hand*half,hand*half,18,.68);
            }
        }
        // Join the mesh tip to the true outer hit edge along the aim
        // axis at contact. No glow, stagger or hit sound on an air swing.
        if(hit && swinging && phase<1){
            at(x,z,face);
            const inner=heavy?31:22;
            solid(0,(reach+inner)/2,9,heavy?2.4:1.4,reach-inner,.8,heavy?0xffc466:mint);
        }
        const recovery=swinging ? Math.min(1,phase/(hit?read(33)-1:4)) : 1;
        const direction=swinging?face-swing:face;
        at(x,z,direction);
        if(heavy){
            const len=roll?9:15+(1-recovery)*15;
            solid(3,6,9+lift,2,14,2,0x8c5138);
            solid(3,10,9+lift,8,2,3,gold);
            solid(3,len/2+6,9+lift,6,len-8,3,0x7988a4,.87);
            solid(3,len,9+lift,9,7,4,0xdad6c9,.8);
            solid(-.5,len/2+6,10+lift,1.4,len-7,2,0xff992f);
            solid(3,len,13+lift,3,3,.7,gold);
        } else {
            for(const i of [-1,1]){
                const active=swinging && i===hand;
                const len=active?17-8*recovery:8;
                const side=i*(active?3:6);
                solid(side,5,10+lift,4,2,2,gold);
                solid(side,5+len/2,10+lift,2.3,len,1.7,active?mint:0xb5e5ee,.8);
                solid(side,5+len,10+lift,1,3,1.6,mint);
            }
        }
    }

    function foe(s,i,t,still) {
        const big=s[i]===3,x=s[i+1],z=s[i+2],wind=s[i+4],r=s[i+5];
        const frozen=s[i+7], weak=s[i+8],target=s[i+9];
        const progress=wind?1-wind/s[i+6]:0;
        const side=Math.atan2(s[1]-x,s[2]-z);
        const stride=still||!s[i+12]?0:sin(t*.41);
        at(x,z);
        ring(0,0,.23,big?11:7,12,ink,0,tau,16);
        if(wind){
            ring(0,0,.52,r,1.8,frozen?0x7ec6ff:0xff4c42);
            ring(0,0,.56,r*progress,1.4,frozen?0xe0ffff:0xffb249);
        }
        at(x+s[i+10],z+s[i+11],side);
        const bone=frozen?0x8bdcff:0xe1cdb2, slate=frozen?0x6897c6:0x776574;
        for(const q of [-1,1]) {
            solid(q*(big?4.8:2.6),stride*q*2,0,big?7:3,big?9:4,6,big?0x534450:bone,.79);
        }
        if(big){
            solid(0,0,5,14,10,12,slate,1.38,7);
            solid(0,6,9,5,2,6,0xff6c32,.57);
            for(const q of [-1,1]){
                solid(q*10,0,12,10,12,8,slate,.76);
                const h=5+(still?0:progress*11);
                solid(q*11,5,h,7,8,8,0x594856,.9);
                solid(q*11,5,h+4,8,9,1.6,0xff833f);
            }
            solid(0,1,16,12,11,8,slate,.76,6);
            solid(0,6,19,7,2,2,0xff8b46);
            solid(0,0,24,7,5,2,0xba927d,.66);
        } else {
            solid(0,0,5,7,6,9,0x622c38,1.36);
            for(const q of [-1,1]){
                solid(q*5,0,10,4,6,4,0x943843,.7);
                solid(q*5,2,7,2,3,5,bone);
            }
            solid(0,1,13,10,9,7,bone,.94,7);
            solid(0,4,13,6,4,3,bone);
            solid(0,5,16,8,1.8,2,0x451b28);
            for(const q of [-1,1])solid(q*2,6,16,1.7,1,1.5,0xff5340);
            solid(0,0,20,8,7,1.7,0xf5e1c5,.72,7);
            solid(6,7,8+progress*5,2,12,2,0xed9f89);
            solid(-6,5,6,7,2,9,0x9c3940,.78);
        }
        at(x,z);
        const bar=big?30:26, color=frozen?0x8ae2ff:weak?gold:0xff6555;
        solid(0,0,bar,19,4,.45,ink);
        solid(-8+8*s[i+3],0,bar+.5,16*s[i+3],2.15,.5,color);
        if(weak) diamond(0,0,bar+6,3.3,gold);
        if(target) for(const q of [-1,1]) diamond(11*q,0,bar+.3,1.8,gold);
        if(wind && !frozen) {
            solid(0,0,bar+6,2.6,2.6,7,0xff762f,1.25);
            diamond(0,0,bar+4,1.6,0xffde6d);
        }
    }
    function effect(s,i,t,still) {
        const kind=s[i],age=s[i+4]/s[i+5],r=s[i+3];
        at(s[i+1],s[i+2],still?0:t*.33);
        if(kind===4) {
            const c=s[i+3]?mint:0xd799ff;
            solid(0,0,10,3,15,2,c);
            for(const q of [-1,1]) solid(q*2,q*6,10,5,2,2,0xf9edff);
        } else if(kind===5) {
            if(still || age>.75) return;
            for(let k=0;k<4;k++){
                const a=k*Math.PI/2;
                diamond(cos(a)*(3+6*age),sin(a)*(3+6*age),12,2.7-2*age,0xffe6a3);
            }
        } else if(kind===6) {
            solid(0,0,2,2,2,still?14:39*(1-age),0xffeb7b,.4);
        } else if(kind===7 || kind===8) {
            if(!still) ring(0,0,.7,r*age,1.5,kind===7?0x8dd6ff:0xe57b44);
        } else if(kind===9) {
            at(s[i+1],s[i+2]+16);
            solid(0,0,25,2,9,1,mint);
            solid(0,0,25,9,2,1,mint);
        }
    }
    function resize(){
        const scale=Math.min(1.75,window.devicePixelRatio||1);
        const width=Math.min(896,Math.round(canvas.clientWidth*scale));
        if(width && canvas.width!==width){
            canvas.width=width;
            canvas.height=Math.round(width*5/8);
        }
        gl.viewport(0,0,canvas.width,canvas.height);
    }
    resize();
    function render(scene,alpha,still) {
        const t=read(14)+alpha;
        n=0;
        knight(scene,t,alpha,still);
        for(let i=16;scene[i];i+=16){
            if(scene[i]<=3) foe(scene,i,t,still);
            else effect(scene,i,t,still);
        }
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        draw(stone,fixed);
        gl.bindBuffer(gl.ARRAY_BUFFER,actors);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,n));
        draw(actors,n/6);
    }
    return {render,resize};
}
