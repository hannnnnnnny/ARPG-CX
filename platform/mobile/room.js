// World coordinates are (east, south, elevation) in combat units.
// One cached room and one streamed mesh per frame, both depth tested.
function createRoom(canvas) {
    // Use the phone's capped high-DPI drawing buffer directly. Avoid
    // resolving a second multisampled buffer on every combat frame.
    const gl = canvas.getContext('webgl', {alpha:false, depth:true, antialias:false, powerPreference:'low-power'});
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
    let n=0, ox=0, oz=0, cs=1, sn=0;
    function at(x=0,z=0,angle=0) {
        ox=x; oz=z; cs=cos(angle); sn=sin(angle);
    }
    function vertex(x,z,h,c,l=1) {
        data[n++]=ox+x*cs+z*sn;
        data[n++]=oz+z*cs-x*sn;
        data[n++]=h;
        data[n++]=(c>>16)*l/255;
        data[n++]=(c>>8&255)*l/255;
        data[n++]=(c&255)*l/255;
    }
    // Reuse the same unit profiles for stage props and moving equipment.
    // Store the face normal separately from the two corner directions.
    const profiles=[];
    function profile(sides){
        const shape=[], scale=sides===4?Math.SQRT1_2:.5;
        for(let i=0;i<=sides;i++){
            const b=tau*i/sides, a=Math.PI/sides+b;
            shape.push({x:scale*cos(a),z:scale*sin(a),nx:cos(b),nz:sin(b)});
        }
        profiles[sides]=shape;
        return shape;
    }
    function solid(x,z,h,width,depth,height,c,taper=1,sides=4,light=1) {
        const shape=profiles[sides]||profile(sides);
        let u=width*shape[0].x, v=depth*shape[0].z;
        for(let i=1;i<=sides;i++){
            const f=shape[i], U=width*f.x, V=depth*f.z;
            // Signed area after the shader's fixed (south, elevation)
            // projection. Each opaque frustum is convex. Its hidden faces
            // cannot cover a visible pixel, even when the actor turns.
            const edge=(U-u)*cs+(V-v)*sn;
            if(.6*height*edge <= .8*(1-taper)*(u*V-U*v)){
                const l=light*(.65-.18*(f.nx*cs+f.nz*sn)-.13*(f.nz*cs-f.nx*sn));
                vertex(x+u,z+v,h,c,l); vertex(x+U,z+V,h,c,l); vertex(x+U*taper,z+V*taper,h+height,c,l);
                vertex(x+u,z+v,h,c,l); vertex(x+U*taper,z+V*taper,h+height,c,l); vertex(x+u*taper,z+v*taper,h+height,c,l);
            }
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
    function lantern(x,z,h,lit=true) {
        solid(x,z,h,7,7,2,0x865235,.8);
        solid(x,z,h+2,5,5,7,lit?0xffbe50:iron,1,6,lit?1.6:1);
        solid(x,z,h+9,8,8,3,0xb56738,.24);
        if(lit) diamond(x,z+3,h+6,2.4,0xfffbd0);
    }
    function traveller(x,z,child) {
        at(x,z,child?-.5:-.85);
        const coat=child?0x7fab57:0xad4143, h=child?9:13;
        ring(0,0,.2,8,8,ink,0,tau,14);
        solid(0,0,1,14,12,h,coat,.55,8);
        solid(0,0,h-2,11,10,3,0xffb545,.92,8);
        solid(0,0,h+1,11,11,8,child?0x885535:0x86313e,.94,8);
        solid(0,4,h+1,8,5,6,0xffca99,.92);
        for(const q of [-1,1])solid(1.8*q,6.5,h+3,1,1,2,ink);
        solid(0,0,h+7,12,12,5,coat,.23,8);
        solid(0,1,h+7,12,11,1.3,0xffc478,1,8);
        if(!child) lantern(-8,3,3);
        at();
    }
    function pine(x,z,h) {
        solid(x,z,-12,4,4,15,0x483948);
        for(let i=0;i<3;i++){
            const d=(3-i)*7;
            solid(x,z,i*h*.22,d,d,h*.49,0x234353,.1,6);
            solid(x,z,i*h*.22+h*.17,d*.7,d*.7,h*.34,0x7795ac,.02,6);
        }
    }
    function landscape(place) {
        const inn=place==='驿站', pier=place==='渡口', bridge=place==='风桥', tower=place==='北塔';
        const wood=inn||pier||bridge;
        solid(160,107,-24,262,232,2,inn?0x251822:0x102137);
        for(let i=0;i<94;i++){
            const x=32+(i*131%256),z=11+(i*79%200);
            solid(x,z,-21,inn?2:3+i%14,.7,.4,inn?0x693c35:0x366080);
        }
        if(!inn && !tower){
            for(let i=0;i<15;i++) {
                if(bridge && i>2 && i<12) continue;
                pine(35+i*18,27+i%3*5,24+(i*23)%22);
            }
            for(const x of [36,284]) for(const z of [66,147,184]) pine(x,z,36);
        }
        solid(160,104,-13,224,112,12,0x211e2e);
        const tone=inn?0x875439:pier?0x655364:bridge?0x525674:tower?0x58506d:0x506374;
        for(let i=0;i<14;i++)for(let k=0;k<7;k++){
            const x=56+i*16,z=56+k*16;
            solid(x,z,-1.3,16,16,1.3,tone,.976,4,.83+((i*7+k*3)%5)*.044);
            if(wood) solid(x,z,-.1,15.9,.48,.22,0x352836);
            if(!wood && (k===0||k===6)) diamond(x,z,.16,2,0xa39584);
        }
        for(const x of [52,268]){
            for(const z of [51,155]){
                solid(x,z,-6,11,11,15,wood?0x664337:iron,.78);
                lantern(x,z,9,!tower||beat>=10);
            }
        }
        if(inn){
            // Hearth, benches and the family's long red runner.
            solid(160,41,-2,224,14,34,0x583546);
            solid(160,41,32,232,17,4,0x9e6640);
            for(const x of [62,92,122,198,228,258]){
                solid(x,47,0,7,10,33,0x956041,.8);
                lantern(x,53,13);
            }
            for(const x of [77,107,213,243]){
                solid(x,48,8,19,2,19,0x251d31);
                for(const q of [-1,1]) solid(x+q*4,50,10,6,2,15,0xef9a52,1,4,1.25);
            }
            solid(160,50,0,38,12,31,0x654651,.81);
            solid(160,56,0,25,2,21,ink);
            solid(160,50,30,38,17,4,0xba7143);
            for(let i=-2;i<=2;i++)solid(160+i*4,58,1,6,6,19-Math.abs(i)*4,0xff8423,.05,6,1.5);
            for(const x of [87,226])solid(x,161,0,45,10,4,0x834b32);
            solid(160,104,.16,201,45,.03,0x792d39);
            for(const z of [84,124])solid(160,z,.19,201,1,.03,0xe09557);
            for(let i=0;i<8;i++)diamond(73+i*25,104,.21,8,0xb65c41);
            traveller(112,104,false);
            if(beat===11)traveller(145,95,true);
        } else if(tower) {
            for(let i=0;i<9;i++){
                const x=56+i*26;
                solid(x,41,-8,24,13,21,iron);
                solid(x,41,13,16,13,9,0x6d7286,.91);
                if(beat>=10)lantern(x,41,22);
            }
            for(const r of [28,33,47])ring(160,104,.1,r,1,0xc09e74,0,tau,8);
        } else if(wood) {
            for(const z of [46,162]){
                solid(160,z,-7,220,5,11,0x51373c);
                for(let i=0;i<6;i++) {
                    const x=65+i*38;
                    solid(x,z,0,6,6,z===46?17:6,0x856753,.86);
                    if(z===46 && (bridge||i%2))lantern(x,z,17);
                }
            }
            if(pier)for(let i=0;i<3;i++){
                solid(189+i*18,40,-1,17,16,14,0xa16a41);
                solid(189+i*18,40,13,3,16,1,0xe4b17a);
            }
        } else {
            for(let i=0;i<11;i++) {
                const x=60+i*20;
                solid(x,104+sin(i)*8,.06,19,32,.05,0x887764,.88,6);
                solid(x,157,0,20,7,3,0x94b4cb,.8,6);
            }
        }
    }
    function towerLight(t,still) {
        const radius=read(36);
        if(radius){
            const x=read(37), z=read(38), h=still?5:5+sin(t*.18);
            ring(x,z,.54,radius,1.45,mint,0,tau,24);
            ring(x,z,.55,radius-3,.75,0xffda8b,0,tau,16);
            for(const q of [-1,1])
                filament([[x,z+2,h],[x+q*5,z+2,h+4],[x+q*5,z+2,h+10],[x,z+2,h+12]],1.3,0x34bba9,0xd1fff3);
        }
        const left=read(39);
        if(left){
            const x=read(40),z=read(41),age=1-left/7;
            if(read(77)){
                // A short seam across the actual contact, perpendicular
                // to the captured charge. A miss never emits this seam.
                at(x,z,Math.atan2(read(66)-read(64),read(67)-read(65)));
                const d=still?14:10+age*7;
                for(const side of [-1,1]){
                    filament([[0,0,2],[side*d*.5,2,3],[side*d,-2,1]],2.3,0xe85621,0xffeda8);
                    solid(side*d*.8,1,1,3,4,still?6:16*(1-age),0xff9e43,.18);
                }
                at();
            }
            ring(x,z,1.7,still?12:9+age*9,2,0xffbc72,0,tau,12);
            for(let i=0;i<6;i++){
                const a=i*tau/6,d=still?12:9+age*8;
                solid(x+cos(a)*d,z+sin(a)*d,1,3,3,still?5:12*(1-age),0xff8537,.12,4,1.35);
            }
        }
    }
    function objective(t,still) {
        const j=current();
        if(!j) return;
        at();
        if(beat===3||beat===4) {
            solid(227,76,0,13,9,9,0xbf6b3e,.83);
            solid(227,76,9,9,6,1,0xffe5b4);
            diamond(227,76,10.1,2,0xbf353a);
        }
        if(j.place==='北塔'){
            if(beat===8) towerLight(t,still);
            if(beat===9){
                // The unlit cradle opens on the last KO. The player alone
                // can install the wick and light the tower.
                ring(160,68,7,12,1.8,0xffb042,0,tau,16);
                for(let i=0;i<6;i++){
                    const a=i*tau/6, h=still?8:8+sin(.14*t+i)*1.2;
                    solid(160+cos(a)*11,68+sin(a)*11,6,4,4,h,0xb5642d,.38,5);
                    diamond(160+cos(a)*11,68+sin(a)*11,6+h,2,0xffefad);
                }
            }
            solid(160,68,0,19,19,6,iron,.68,8);
            solid(160,68,6,10,10,10,0xb28b5a,1.44,8);
            if(beat>=10){
                for(const q of [-1,0,1])solid(160+q*4,68,16,8,8,27-Math.abs(q)*11,0xff9a22,.04,7,1.55);
                traveller(229,111,true);
            }
        }
        if(!j.point) return;
        const [x,z]=j.point;
        const lift=still?0:sin(t*.16)*1.8;
        ring(x,z,.44,15,1.5,gold);
        ring(x,z,.45,13,.7,0xffdb82);
        const h=(j.speaker||beat===11?37:26)+lift;
        solid(x,z,h,1,1,7,0xffbe43,8,4,1.7);
        solid(x,z,h+7,8,8,6,0xffedaf,.04,4,1.65);
        if(!nearPoint()){
            const dx=x-read(8),dz=z-read(9),l=Math.hypot(dx,dz);
            for(let d=20;d<l-17;d+=12)diamond(read(8)+dx*d/l,read(9)+dz*d/l,.37,1.75,0xffce7e);
        }
    }

    let fixed=0, locationKey;
    function backdrop(){
        // The wharf, bridge and unlit tower do not change on a kill.
        const key=chapter ? (beat>=10 ? beat : current().place) : -1;
        if(key===locationKey)return;
        locationKey=key;
        n=0;
        at();
        if(chapter)landscape(current().place);
        else crypt();
        fixed=n/6;
        gl.bindBuffer(gl.ARRAY_BUFFER,stone);
        gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,n),gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,actors);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    function knight(s,t,alpha,still) {
        const x=s[1],z=s[2], heavy=read(27), roll=read(12), attack=read(11);
        const swinging=attack&&!roll&&!s[8], hit=!!s[6];
        const aim=s[5]*tau/64, face=swinging ? Math.PI/2-aim :
            roll ? Math.atan2(s[11],s[12]) : read(45) ? Math.PI/2-read(46)*tau/64 : s[9]||s[10] ? Math.atan2(s[9],s[10]) : s[3]*1.12;
        const step=still||!s[4]?0:sin(t*.55);
        // Wind up only inside the existing cooldown while held. The first
        // press and a dodge cancel remain immediate simulation events.
        const ready=!still&&!roll&&s[14]&&s[13]>0&&s[13]<=3?(4-s[13]+alpha)*.22:0;
        const load=heavy?ready*4:ready*2;
        const contact=hit&&swinging&&!still?Math.max(0,1-(read(33)-attack+alpha)/3):0;
        const dip=s[8]?8:roll?4:0, lift=Math.abs(step)*.85-dip-load*.36-contact*1.4;
        at(x,z);
        ring(0,0,.26,9,9,ink,0,tau,16);
        ring(0,0,.32,10,1.25,mint);
        if (read(24)) {
            ring(0,0,3,13,1.6,gold);
            for(const q of [-1,1]){
                filament([[0,12,4],[q*7,12,10],[q*8,12,20],[0,12,24]],1.35,0xda7223,0xfff0a8);
                diamond(q*12,0,10,2.6,gold);
            }
        }
        if(roll&&!still){
            at(x,z,face);
            for(const q of [-1,1])solid(q*6,-9,2,1.3,11,.7,mint);
        }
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
        if(exploring() && !swinging){
            // Keep the blade down while speaking with a traveller.
            solid(7,-2,2,heavy?4:2,4,11,iron,.8);
            solid(7,-2,12,heavy?5:3,4,2,gold);
            return;
        }
        if(chapter&&!exploring()){
            const links=read(34);
            at(x,z);
            if(links)for(const q of [-1,1]){
                const c=heavy?gold:mint;
                if(heavy||links===2)ring(0,0,.48,12,1.65,c,q*Math.PI/2-.58,1.16,9);
                else diamond(0,q*12,.48,1.8,c);
            }
        }
        const hand=heavy?1:read(28)?1:-1;
        const phase=swinging?Math.max(0,(hit?read(33):5)-attack+alpha-1):0;
        const special=hit&&swinging?read(35):0;
        const half=special?(heavy?Math.PI/2:Math.PI):read(31)*tau/64;
        const follow=Math.min(1,phase/(heavy?3:1.7));
        const swing=hand*half*(1-(1-follow)**2);
        const reach=read(30);
        if(swinging){
            at(x,z);
            // The whole collision sector is marked on contact. The bright
            // edge follows through it without moving the captured aim.
            if(special){
                const span=2*half, q=Math.min(1,phase/(heavy?6:4));
                const c=heavy?0xffaf41:0x4aebd2;
                if(q<1){
                    ring(0,0,.46,reach,2.2-q,c,aim-half,span,44);
                    if(!still){
                        const a=aim-half+q*span*.5;
                        if(heavy){
                            // A moving shock front bounded by the actual half disc.
                            ring(0,0,4,reach*(.43+.57*q),3*(1-q),0xffdb7c,aim-half,span,22);
                            for(let k=0;k<7;k++){
                                const angle=aim-half+(k+.5)*span/7;
                                solid(cos(angle)*(reach-3),sin(angle)*(reach-3),.8,
                                    3,3,9*(1-q),0xffac43,.12,4,1.48);
                            }
                        }else{
                            for(const side of [0,Math.PI]){
                                ring(0,0,9,reach-3,3-1.8*q,mint,a+side,2.56,18,.75);
                                ring(0,0,9.6,reach-3,.95,0xe3fffa,a+side+1.5,1.06,10);
                            }
                        }
                    }
                }
            } else if(phase<(heavy?4:2.5)) {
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
        const direction=(swinging?face-swing*(1-recovery**3):face)+ready*(heavy?.86:-hand*.55);
        at(x,z,direction);
        if(heavy){
            const len=roll?9:15+(1-recovery)*15;
            solid(3,6,9+lift+load,2,14,2,0x8c5138);
            solid(3,10,9+lift+load,8,2,3,gold);
            solid(3,len/2+6,9+lift+load,6,len-8,3,0x7988a4,.87);
            solid(3,len,9+lift+load,9,7,4,0xdad6c9,.8);
            solid(-.5,len/2+6,10+lift+load,1.4,len-7,2,0xff992f);
            solid(3,len,13+lift+load,3,3,.7,gold);
        } else {
            for(const i of [-1,1]){
                const active=swinging && i===hand;
                const len=active?17-8*recovery:8+load;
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
        const sentinel=big&&chapter&&beat===8;
        const lane=sentinel&&read(63);
        const progress=wind?1-wind/(lane?read(69):s[i+6]):0;
        const release=still?0:s[i+14]/5;
        const stagger=still?0:s[i+15]/3;
        const side=Math.atan2(s[1]-x,s[2]-z);
        const stride=still||!s[i+12]?0:sin(t*.41);
        at(x,z);
        ring(0,0,.23,big?11:7,12,ink,0,tau,16);
        if(sentinel&&read(76)&&!frozen){
            const sweep=read(76)/read(78);
            for(const a of [0,Math.PI]){
                ring(0,0,1.1,16,2.3,mint,a-1.2*sweep,2.4*sweep,12);
                diamond(cos(a)*16,0,1.3,2.7,0xffffcd);
            }
        }
        if(wind&&!lane){
            ring(0,0,.52,r,1.8,frozen?0x7ec6ff:0xff4c42);
            ring(0,0,.56,r*progress,1.4,frozen?0xe0ffff:0xffb249);
            if(!frozen)for(let k=0;k<8;k++){
                const a=k*tau/8;
                diamond((r-2)*cos(a),(r-2)*sin(a),.6,progress>.72?2.5:1.6,0xffce6b);
            }
        }
        // Close the four notches on the same radius and clock as the blow.
        if(sentinel&&wind&&!lane&&!frozen){
            for(let q=0;q<4;q++){
                const a=q*tau/4, d=still?r-4:r-10+progress*8;
                ring(0,0,1,d,2.5,0xffe08d,a-.26,.52,6);
            }
        }
        const lunge=still?0:release*3-progress*progress*1.8;
        at(x+s[i+10]+lunge*sin(side),z+s[i+11]+lunge*cos(side),side+stagger*.24);
        const bone=frozen?0x8bdcff:0xe1cdb2, slate=frozen?0x6897c6:0x776574;
        for(const q of [-1,1]) {
            solid(q*(big?4.8:2.6),stride*q*2,0,big?7:3,big?9:4,6,big?0x534450:bone,.79);
        }
        if(big){
            solid(0,0,5,14,10,12,slate,1.38,7);
            solid(0,6,9,5,2,6,0xff6c32,.57);
            for(const q of [-1,1]){
                solid(q*10,0,12,10,12,8,slate,.76);
                const h=5+(still?0:progress*14-release*4-stagger*2);
                solid(q*11,5,h,7,8,8,0x594856,.9);
                solid(q*11,5,h+4,8,9,1.6,0xff833f);
            }
            solid(0,1,16,12,11,8,slate,.76,6);
            solid(0,6,19,7,2,2,0xff8b46);
            solid(0,0,24,7,5,2,0xba927d,.66);
            if(sentinel){
                const fire=frozen?0x9decff:read(76)?mint:wind?0xffd883:0xf28b3b;
                for(const q of [-1,1]){
                    solid(q*9,0,19,5,6,10,0x986441,.62);
                    solid(q*9,0,29,4,5,wind?8:4,fire,.08,5,1.35);
                }
                solid(0,6,11,4,3,wind?8:4,fire,.37);
            }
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
            solid(6,7+release*4,8+progress*8-stagger*3,2,12+release*5,2,wind?0xff773a:0xed9f89);
            solid(6,13+release*6,8+progress*8-stagger*3,3,3,2,0xffc88a,.25);
            solid(-6,5,6,7,2,9,0x9c3940,.78);
        }
        at(x,z);
        if(!still&&s[i+13]&&!frozen){
            ring(0,0,1,big?12:9,1.6,0xffdfac,0,tau,8);
        }
        const bar=sentinel?40:big?30:26, color=frozen?0x8ae2ff:weak?gold:0xff6555;
        solid(0,0,bar,19,4,.45,ink);
        solid(-8+8*s[i+3],0,bar+.5,16*s[i+3],2.15,.5,color);
        if(frozen){
            for(const q of [-1,1]){
                solid(q*(big?12:8),3,.5,6,7,16,0x659eff,.03,5,1.5);
                solid(q*5,8,.5,4,6,9,0xaffaff,.02,5,1.4);
            }
            ring(0,0,.49,big?14:11,1.5,0xa4efff,0,tau,6);
        }
        if(weak) {
            const gap=still?3:2+Math.max(0,s[i+8]-24)*.58;
            for(const q of [-1,1]){
                filament([[q*gap,0,bar+5],[q*(gap+4),0,bar+11],[q*gap,0,bar+15]],1.55,0xff762c,0xffdd63);
                ring(0,0,1,13,1.6,gold,q*Math.PI/2+.22,2.7,10);
            }
        }
        if(target) for(const q of [-1,1]) diamond(11*q,0,bar+.3,1.8,gold);
        if(wind && !frozen) {
            solid(0,0,bar+6,2.6,2.6,7,0xff762f,1.25);
            diamond(0,0,bar+4,1.6,0xffde6d);
        }
    }
    // Camera-facing strips with a coloured sheath and a narrower bright core.
    // Bias along the view ray so the second pass doesn't move either endpoint.
    function filament(points,width,outer,inner) {
        for(const core of [0,1]){
            const c=core?inner:outer;
            for(let j=1;j<points.length;j++){
                const [x,z,h]=points[j-1], [X,Z,H]=points[j];
                const dx=X-x, dy=.8*(Z-z)-.6*(H-h);
                const k=(core?.38:1)*width/(Math.hypot(dx,dy)||1);
                const u=dy*k,v=-dx*k;
                function p(a,b,d,sign) {
                    vertex(a+sign*u,b+sign*.8*v+core*.18,d-sign*.6*v+core*.24,c);
                }
                p(x,z,h,1);p(X,Z,H,1);p(X,Z,H,-1);
                p(x,z,h,1);p(X,Z,H,-1);p(x,z,h,-1);
            }
        }
    }
    function lightning(s,i,age,still) {
        const x=s[i+1],z=s[i+2];
        // The mobile rune hits independently. Only link actual strike
        // records born together. Cooldown exceeds the bolt lifetime.
        let from=0;
        for(let j=16;j<i;j+=16)if(s[j]===6&&s[j+4]===s[i+4])from=j;
        const strength=still?.86:Math.min(1,(1-age)*2.5);
        const arc=(points,w)=>filament(points,strength*w,0x4983ff,0xf3ffff);
        at();
        if(from) {
            const dx=x-s[from+1], dz=z-s[from+2];
            arc([[x-dx,z-dz,22],[x-.72*dx,z-.72*dz,35],[x-.48*dx,z-.48*dz,27],
                [x-.27*dx,z-.27*dz,41],[x,z,22]],1.9);
        }
        at(x,z);
        const q=from?1:-1;
        const a=still?1:1-age*.35;
        const root=[[15*q,-16,133],[21*q,-12,106],[5*q,-8,81],[16*q,-6,82],
            [6*q*a,-3,55],[12*q,-2,58],[0,0,18]];
        arc(root,from?2.45:3.25);
        arc([root[4],[-3*q,0,50],[-2*q,0,42],[-10*q,0,36]],1.12);
        arc([root[3],[24*q,0,72],[22*q,0,63],[31*q,0,51]],1.24);
        ring(0,0,.72,still?13:10+age*11,strength*2,0x7ccaff,0,tau,8);
        if(!still)for(const side of [-1,1])
            arc([[0,0,18],[side*8,2,21],[side*12,4,10],[side*16,6,12]],1.1);
    }
    // A defeated armour shell falls apart, releasing one ember. The
    // simulation owns the location and lifetime, including double kills.
    function releaseEmber(x,z,age,still) {
        const life=1-age;
        at(x,z);
        if(!still){
            const fall=Math.min(1,age*1.8);
            const d=4+8*fall, h=1+11*(1-fall*fall);
            for(const q of [-1,1]){
                solid(q*d,2,h,7*life,7*life,6*life,0xbb7761,.64);
                solid(q*d,2,h+5*life,6*life,6*life,1.4*life,0xffbe62,.83);
            }
            solid(0,-3,2+h*1.25,9*life,8*life,7*life,0x88707a,.71,6);
            ring(0,0,.58,5+10*fall,2*life,0xf79855,0,tau,8);
        }
        const rise=still?22:12+age*29;
        const size=still?4:Math.min(5,13*life);
        solid(0,3,rise,size*.14,size*.14,size*1.45,0xffab39,7,5,1.7);
        solid(0,3,rise+size*1.45,size,size,size*1.5,0xffedaf,.02,5,1.7);
        if(!still) for(const q of [-1,1])
            diamond(q*(3+age*6),4,rise-4,life*2.5,0xffe897);
    }
    function effect(s,i,t,still) {
        const kind=s[i],age=s[i+5]?s[i+4]/s[i+5]:0,r=s[i+3];
        const x=s[i+1],z=s[i+2];
        at(x,z);
        if(kind===4) {
            const c=r?mint:0xc57cff;
            const dx=s[i+4],dz=s[i+5];
            if(!still)filament([[-dx*2,-dz*2,11],[-dx,-dz,11],[0,0,11]],1.6,c,0xfff1ff);
            at(x,z,still?0:t*.57);
            for(const q of [-1,1]) {
                ring(0,0,12,9,3,c,q*Math.PI/2,2.6,10,.5);
                solid(0,q*5,11,3,8,2,0xfff4ff,.7);
                solid(q*2,q*7,12,5,2,2,c);
            }
        } else if(kind===5) {
            if(still || age>.8) return;
            const c=read(27)?0xffa245:mint;
            for(let k=0;k<4;k++){
                const a=k*Math.PI/2+.51;
                const d=4+age*9, e=d+(1-age)*8;
                filament([[cos(a)*d,7+sin(a)*d,16],[cos(a)*e,7+sin(a)*e,16]],1.6-1.3*age,c,0xfff6cc);
            }
        } else if(kind===6) lightning(s,i,age,still);
        else if(kind===7){
            const radius=still?r:r*Math.min(1,.23+age*1.3);
            ring(0,0,.72,radius,2.1-age,0xafedff,0,tau,12);
            for(let k=0;k<12;k++){
                const a=k*tau/12;
                const h=still?5:4+sin(age*Math.PI)*(k%2?6:13);
                solid(cos(a)*radius,sin(a)*radius,1,5,5,h,0x72dfff,.03,5,1.42);
            }
        } else if(kind===8) {
            if(!still)ring(0,0,.7,r*age,3-age*2,0xff8b4b,0,tau,12);
        } else if(kind===10) {
            releaseEmber(x,z,Math.max(0,(s[i+4]-1+t-read(14))/s[i+5]),still);
        } else if(kind===9) {
            at(x,z+16);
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
    function groundSigns(s,alpha,still){
        // Lock the stripe to the captured endpoints, even if the hero turns.
        if(read(63)||read(70)){
            const x=read(64),z=read(65),dx=read(66)-x,dz=read(67)-z;
            const length=Math.hypot(dx,dz),r=read(68);
            at(x,z,Math.atan2(dx,dz));
            if(read(63)){
                const cold=read(44),front=length*(1-read(42)/read(69));
                solid(0,length/2,.38,2*r,length,.04,cold?0x254565:0x822533);
                for(const sign of [-1,1])
                    solid(sign*(r-1),length/2,.48,2,length,.06,cold?mint:0xff5336);
                solid(0,front,.62,r*2,2,.04,cold?0xccffff:0xffe48a);
                for(let y=15;y<length;y+=12)
                    diamond(0,y,.55,2.2,cold?mint:y<front?0xffd680:0xec6347);
            }else solid(0,length/2,.46,read(70)*.44,length,.04,0xffbc86);
        }
        if(read(45)&&!read(12)&&(pointerAim||arrowAim||controller?.dx||controller?.dy)){
            const a=read(46)*tau/64,reach=read(30);
            const charged=read(34)===(read(27)?1:2);
            const half=charged?(read(27)?tau/4:tau/2):read(31)*tau/64;
            at(s[1],s[2]);
            ring(0,0,.73,reach,.85,mint,a-half,2*half,24);
            // The arrow marks input, not a prediction of a landed hit.
            at(s[1],s[2],Math.PI/2-a);
            for(const side of [-1,1]){
                vertex(0,reach+2,.93,0xffffff);
                vertex(0,reach-2,.93,mint);
                vertex(4*side,reach-5,.93,mint);
            }
        }
        const lift=read(50),life=read(51),wind=read(52),after=read(53);
        if(!(lift||life||wind||after))return;
        const x=read(72)/256,z=read(73)/256,r=read(60),step=read(62);
        const color=step?0xf7abff:mint;
        at();
        if(lift||life||wind){
            ring(x,z,.66,r,wind?2:1,color,0,tau,56);
            if(read(75)&&r>36)for(let i=0;i<8;i++)
                ring(x,z,.72,r-2,1.5,gold,i*tau/8-.11,.22,4);
            const q=still?1:Math.min(1,(3-lift+alpha)/3);
            lantern(x+(read(56)-x)*(1-q),z+(read(57)-z)*(1-q),1+24*sin(Math.PI*q));
        }
        if(after&&read(58)){
            ring(x,z,2,r*(still?1:.5+after/14),1+after*.25,0xffe3a2);
        }
        if(life||read(59)){
            const d=Math.hypot(x-s[1],z-s[2]);
            at(s[1],s[2],Math.atan2(x-s[1],z-s[2]));
            solid(0,d/2,2,1,d,.1,color);
            for(let y=12;y<d-6;y+=14){
                for(const side of [-1,1]){
                    vertex(0,y+3*(step?1:-1),2.4,0xffffff);
                    vertex(0,y-2*(step?1:-1),2.4,color);
                    vertex(side*4,y-2*(step?1:-1),2.4,color);
                }
            }
        }
    }
    function render(scene,alpha,still) {
        const t=read(14)+alpha;
        backdrop();
        n=0;
        if(chapter&&!exploring())groundSigns(scene,alpha,still);
        knight(scene,t,alpha,still);
        for(let i=16;scene[i];i+=16){
            if(scene[i]<=3) foe(scene,i,t,still);
            else effect(scene,i,t,still);
        }
        objective(t,still);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        draw(stone,fixed);
        gl.bindBuffer(gl.ARRAY_BUFFER,actors);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,n));
        draw(actors,n/6);
    }
    return {render,resize};
}
