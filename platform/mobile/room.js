// World coordinates are (east, south, elevation) in combat units.
// One moving depth-tested mesh over the illustrated chapter or cached practice geometry.
function createRoom(canvas) {
    // Use the phone's capped high-DPI drawing buffer directly. Avoid
    // resolving a second multisampled buffer on every combat frame.
    const gl = canvas.getContext('webgl', {alpha:chapter, depth:true, antialias:false, powerPreference:'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program, s);
    }
    const eye=chapter?116:128;
    shader(gl.VERTEX_SHADER, `
        attribute vec3 p, rgb;
        varying lowp vec4 tint;
        void main(){
            vec2 view = mat2(-.8,.6,.6,.8) * vec2(p.y-104.,p.z);
            gl_Position = vec4((p.x-160.)/${eye}., (view.x-6.)/(${eye}.*.625), -view.y/128., 1.);
            // Two pools of cool window light meet the warm braziers.
            vec2 floorPos = (p.xy-vec2(160.,104.))/vec2(130.,83.);
            float falloff = clamp(1.06-.29*dot(floorPos,floorPos),.53,1.);
            float fire = max(0.,1.-abs(p.y-50.)/36.) *
                         max(0.,1.-abs(mod(abs(p.x-160.)-5.,56.)-28.)/26.);
            vec3 lit = rgb * mix(falloff,1.,clamp(p.z*.12,0.,1.)) + vec3(.19,.073,.024)*fire;
            tint = rgb.r<0. ? vec4(0.,0.,0.,rgb.g) : vec4(lit,1.);
            // Negative blue denotes a premultiplied stroke, streamed
            // after opaque meshes. Red selects the material, green the glint.
            if(rgb.b<0.){
                vec3 dye=mix(vec3(.18,.65,.74),vec3(1.,.43,.09),rgb.r);
                tint=vec4(mix(dye,vec3(1.,.98,.86),rgb.g)*(-rgb.b),-rgb.b);
            }
        }`);
    shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying lowp vec4 tint;
        void main(){gl_FragColor=tint;}`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if(chapter){
        gl.clearColor(0,0,0,0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    }else gl.clearColor(.035,.04,.078,1);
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
    const gold=0xeeb76e, mint=0x77e5d1, ink=0x111527, iron=0x46526b;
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
    // A folded, trailing hem with a moving lower edge. The mantle
    // follows the shoulders and swings away from the advancing boot.
    function mantle(width,neck,hem,sway,dark,light,trim){
        for(let i=-3;i<3;i++){
            const panel=i%2?dark:light;
            const edge=(k,level,c)=>{
                const x=k*width/3;
                const fold=k%2?1.4:0;
                const low=hem+Math.abs(k)*.86+fold;
                vertex(x*(1-level*.34)+sway*(1-level),
                    -9+Math.abs(x)*.68+fold+level*(5-Math.abs(x)*.32),
                    low+(neck-low)*level,c,.83+.11*cos(k));
            };
            edge(i,1,panel);edge(i,0,panel);edge(i+1,0,panel);
            edge(i,1,panel);edge(i+1,0,panel);edge(i+1,1,panel);
            edge(i,.04,trim);edge(i,.12,trim);edge(i+1,.07,trim);
        }
    }
    function seat(x,z){
        at(x,z);
        shadow(9);
        for(const q of [-1,1])for(const k of [-1,1])
            link(5*q,4*k,.4,4*q,3*k,7,1.1,1.5,0x774123);
        solid(0,0,6,14,12,2.2,0x9a582b,1,8);
        solid(0,0,8,13,11,1.2,0xc9874b,.9,8);
    }
    function traveller(x,z,child,t,still){
        const seated=beat===11;
        if(seated)seat(x,z);
        at(x,z,seated?Math.atan2(160-x,81-z):child?-.65:-1.15);
        const coat=child?0x516635:0x823239;
        const h=(child?14:seated?20:24)+(still?0:.52*sin(t*.12));
        if(seated){
            for(const q of [-1,1]){
                link(q*2,0,10,q*3,7,9,3,2.4,coat);
                link(q*3,7,9,q*3,8,2,2,1.6,0x542f24);
                solid(q*3,9,1,4,6,2,0x392429);
            }
        }else{
            shadow(14);
            solid(0,0,.4,17,14,h*.63,coat,.48,10);
            solid(0,0,1.4,17,14,1.1,0xc48245,.94,10);
        }
        solid(0,0,h*.51,8,7,h*.49,coat,1.48,8);
        solid(0,0,h*.55,10,9,2,0x503323,.93,8);
        solid(0,0,h-4,16,11,5,0xba774a,.55,10);
        for(const q of [-1,1]){
            solid(q*6,2,h-8,4,5,7,coat,.81,6);
            solid(q*6,4,h-8,3,4,2.4,0xefa56d,1,6);
        }
        // Linen kerchief, hood, cheek and two dark braids.
        solid(0,0,h,9,9,5,0x50201f,1.05,9);
        solid(0,3,h,7,6,6,0xffc68b,.87,8);
        shell(0,-.6,h+4,5.4,5.5,4.7,child?coat:0xd6bf93,.07);
        mantle(7,h,h-12,.6,0x553239,coat,0xe6b373);
        for(let j=0;j<5;j++){
            link(-4,1,h+4,2+j*.64,3,h+7-j*.7,.65,.47,0xffdfb4);
            link(-3+j*.6,1,h-2,1+j*.75,5,h-4,.73,.82,0xe5aa6c);
        }
        for(const q of [-1,1]){
            solid(q*1.7,5.7,h+2,1,1,1.1,0x472021);
            solid(q*4,3,h-4,2.2,2,9,0x4b2521,1,6);
        }
        if(!child){
            lantern(-8,seated?-1:5,h-14);
            flare(-8,seated?3:9,h-8,12,1,.78);
        }
        at();
    }
    // Black premultiplied contact penumbra. The red sentinel selects
    // per-vertex opacity in the same depth-tested stream as the meshes.
    function shadow(radius){
        const point=(x,z,opacity)=>{
            vertex(x,z,.18,-65536);
            data[n-2]=opacity;
        };
        for(let k=0;k<16;k++){
            point(0,0,.96);
            for(const j of [k,k+1]){
                const a=j*tau/16;
                point(radius*(cos(a)+.12),radius*(sin(a)*.78+.18),0);
            }
            // Raking sun over the water, cast to camera right.
            point(0,0,.48);
            for(const j of [k,k+1]){
                const a=j*tau/16;
                point(radius*(1.46*cos(a)+1.05),radius*(sin(a)*.76+.45),0);
            }
        }
    }
    function landscape(place){
        const locations={'驿站':'inn','北坡':'road','渡口':'wharf','风桥':'bridge','北塔':'tower'};
        $('stage').dataset.place=locations[place];
        $('field').classList.toggle('interior',place==='驿站'&&beat===11);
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
    function northPassage(x,z,still) {
        // The lit threshold sits behind the interaction point. Leave the
        // walking lane clear so the post never covers an arriving hero.
        const gateX=x-9,gateZ=z-23,turn=-.34;
        at(gateX,gateZ,turn);
        shadow(22);
        solid(0,0,.3,40,12,3,0x372b27,.91);
        solid(0,5,1,29,8,1.3,0x85634c);
        for(const side of [-1,1]){
            const p=side*16;
            solid(p,0,1,10,11,7,0x443b38,.8);
            solid(p,0,7,6,7,32,0x694032,.86);
            for(const h of [8,32,37])solid(p,0,h,7,8,1.5,0xbd8352,.94);
            link(p,1,25,side*6,1,37,2,2,0x895138);
            solid(p,4,17,3,2,10,0x902d21,.85);
            diamond(p,5,24,1.9,0xffc878);
            lantern(p,5,8);
        }
        solid(0,0,38,42,11,4,0x473332,.94);
        solid(0,0,42,42,13,1.3,0xae7d50);
        solid(0,0,43,42,13,5,0x353342,.64);
        solid(0,0,48,32,6,2,0x98694b,.83);
        // Swing both leaves away from the hero. Keep the entrance open
        // throughout interaction range without advancing the journey.
        const distance=Math.hypot(x-read(8),z-read(9));
        const open=still?Number(nearPoint()):Math.max(0,Math.min(1,(65-distance)/34));
        // A shallow vista behind the leaves. Keep both ridges inside the
        // opening so closed doors occlude the road at a distance.
        solid(0,-5,2,27,1,34,nearPoint()?0x678799:0x243847);
        for(const side of [-1,1]){
            solid(side*6,-4,3,13,1,side<0?21:17,0x283545,.03);
            solid(side*8,-3,2,11,1,12,0x192431,.16);
            for(let i=0;i<3;i++){
                solid(side*(4+i*3),-2,3,3,2,6+i*2,0x121c25,.02,5);
                solid(side*(5+i*4),4,43,1,3,4,0x9d643f);
            }
        }
        solid(0,-1,3,9,1,9,0x7693a2,.12);
        diamond(0,0,13,1.4,0xffda81);
        for(const side of [-1,1]){
            at(gateX+side*13*cos(turn),gateZ-side*13*sin(turn),turn-side*open*1.32);
            for(let i=0;i<4;i++)
                solid(-side*(1.6+3.2*i),0,3,3,2.1,33,i%2?0x54312a:0x77432c);
            for(const h of [7,30])solid(-side*6,0,h,13,3,2,0x302834);
            solid(-side*10,2,16,2,2,4,0xffbf5a);
        }
        at();
    }
    function supper(t,still){
        at(160,81);
        shadow(20);
        for(const q of [-1,1]){
            for(const k of [-1,1])solid(9*q,k*7,0,4,4,10,0x693921,1.2,6);
            link(9*q,-7,4,9*q,7,4,1,1,0x9a572f);
        }
        solid(0,0,9,36,31,2,0x763921,1,12);
        solid(0,0,11,36,31,1.5,0xb77239,.96,12);
        ring(0,0,12.6,14,1.1,0x6c3723,0,tau,12);
        // The letter at the wharf mentions cold soup. The last bowl
        // appears only when the courier accepts the empty seat.
        for(const [x,z] of [[-4,-7],[10,1],[-9,4]]){
            if(x===-9&&mode!=='win')continue;
            solid(x,z,12.7,4,4,2.6,0xd8bf90,1.9,9);
            solid(x,z,15.3,6.3,6.3,.3,0xe88e36,1,9);
            diamond(x+1,z,15.7,1.2,0x7e963a);
            if(!still)for(let k=0;k<3;k++){
                const u=(t*.017+k/3)%1;
                diamond(x+sin(u*6+t*.06),z,16+u*9,.86*(1-u),0xffedc6);
            }
        }
        at();
    }
    function landing(x,z,ready){
        // Extend the wharf all the way out of frame. The last playable
        // ground remains level and the mooring lamps flank the approach.
        at(x-4,z);
        for(let i=0;i<8;i++){
            const a=6+5*i;
            solid(a,0,-2,4.6,32,2, i%2?0x744731:0x87583b);
            for(const q of [-1,1]){
                solid(a,q*13,.02,1.4,1.4,.45,0x9a6948,.7,6);
                solid(a,q*16,-1,5,2,2,0x452e28);
            }
        }
        for(const side of [-1,1]){
            const edge=side*17;
            for(const a of [9,29]){
                solid(a,edge,0,5,5,12,0x523831,.85,7);
                for(const h of [3,10])solid(a,edge,h,5.5,5.5,1.5,0xb78753,.97,7);
                if(a===9)lantern(a,edge,12,ready);
            }
            filament([[9,edge,9],[18,edge,6],[29,edge,9],[40,edge,7]],1.2,0x523b32,0xc39463);
        }
        at();
    }
    function ascent(x,z,ready){
        // Keep the approach flush with the bridge. Climb only on the
        // western lip, where the remaining steps leave the viewport.
        at(x+12,z);
        for(let i=0;i<7;i++){
            const a=-7-5*i,h=i<3?0:(i-2)*2.2;
            solid(a,0,-3,5,32,3+h,0x444653);
            solid(a+.5,0,h,4.2,31,.32,i%2?0x636e7b:0x768092);
            for(const side of [-1,1])solid(a,side*16,h,5,2,2,0x98734f);
        }
        for(const side of [-1,1]){
            const edge=side*18;
            solid(-17,edge,0,9,9,3,iron,.8);
            solid(-17,edge,3,6,6,14,0x545a6c,.87,6);
            for(const h of [4,15])solid(-17,edge,h,7,7,1.4,0xc49257,.98,6);
            solid(-17,edge,17,9,9,3,0x9f6a46,.56,6);
            solid(-17,edge,20,5,5,ready?9:5,ready?mint:0xf0bd70,.05,5);
            filament([[-17,edge,13],[-30,edge,23]],1.6,0x383442,0xd2a764);
        }
        at();
    }
    function objective(t,still) {
        const j=current();
        if(!j) return;
        at();
        if(j.place==='驿站'){
            if(beat===1)northPassage(...j.point,still);
            if(beat===11){
                seat(...j.point);
                supper(t,still);
                traveller(154,60,false,t,still);
                traveller(182,81,true,t,still);
            }else traveller(112,104,false,t,still);
        }
        if(beat>=3&&beat<=5) {
            at(227,76,-.27);
            shadow(13);
            solid(0,0,.2,15,10,7,0x9b5839,.84,7);
            if(beat===5){
                // Fold the lid back. The seal and letter have gone with
                // the traveller, while the empty bag stays beside the quay.
                solid(0,-5,6,14,2,6,0xca885d,.8);
                solid(0,0,7,11,7,.3,0x382321,.96,7);
                for(const q of [-1,1])solid(4*q,0,1,1.6,11,6,0x4c3327,.88);
                solid(0,5,3,3,1,2,0xe5ad69);
            }else{
                solid(0,0,7,14,9,1.6,0xb97b46,.86,7);
                for(const q of [-1,1])solid(4*q,0,1,1.6,10,8,0x4c3327,.88);
                solid(0,0,8.6,8,6,.7,0xf1d8a3);
                diamond(0,0,9.4,1.8,0x9d2a21);
            }
            at();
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
            // Recessed brazier. The central coal stays dark until lit.
            at(160,68);
            shadow(16);
            solid(0,0,.3,20,20,4,0x414452,.71,10);
            solid(0,0,4,14,14,1.4,0xa37546,.94,10);
            solid(0,0,5,12,12,6,0x393746,.65,8);
            solid(0,0,11,8,8,5,0x79563f,2,10);
            solid(0,0,16,16,16,.6,0x191e2b,.98,10);
            ring(0,0,16.7,8,1.2,0xd5a267,0,tau,10);
            for(let k=0;k<6;k++)solid(7*cos(k*tau/6),7*sin(k*tau/6),14,2,2,6,0xc09760,.23,6);
            at();
            if(beat>=10){
                for(let i=0;i<7;i++){
                    const a=i*tau/7;
                    const h=11+(still?0:3*sin(t*.21+i));
                    solid(160+cos(a)*4,68+sin(a)*4,16,6,6,h,0xd85525,.04,6);
                }
                solid(160,68,17,9,9,17,0xffce61,.15,7,1.15);
                traveller(229,111,true,t,still);
            }
        }
        if(!j.point||beat===11&&mode==='win') return;
        const [x,z]=j.point;
        const lift=still?0:sin(t*.16)*1.8;
        // Lift the doorway marker clear of both the lintel and a player
        // standing in the threshold. A ready exit changes shape and hue.
        const gate=beat===1, ready=nearPoint();
        if(beat===5)landing(x,z,ready);
        if(beat===7)ascent(x,z,ready);
        const h=(gate?91:beat===5||beat===7?55:j.speaker||beat===11?42:31)+lift;
        if(gate)at(-9,0);
        for(const q of [-1,1]){
            filament([[x,z,h],[x+q*3,z,h+6],[x,z,h+12]],1.4,0x8c5326,0xffe9ae);
        }
        diamond(x,z,h+6,1.9,ready?mint:0xffe4a3);
        if(ready)filament([[x-4,z,h-1],[x,z,h-5],[x+4,z,h-1]],1.3,0x193b40,mint);
        at();
        if(!j.speaker&&beat!==11)for(const a of [0,Math.PI])
            ring(x,z,.44,12,1,gold,a-.84,1.68,14,.48);
        if(!ready){
            const dx=x-read(8),dz=z-read(9),l=Math.hypot(dx,dz);
            if(beat===5||beat===7){
                // Point along the deck, even when approaching from behind.
                at(read(8),read(9),Math.atan2(dx,dz));
                for(let d=19;d<l-14;d+=16)
                    filament([[-3,d-3,.62],[0,d,.62],[3,d-3,.62]],1.65,0x513422,0xffe3a5);
                at();
            }else for(let d=20;d<l-17;d+=12)diamond(read(8)+dx*d/l,read(9)+dz*d/l,.37,1.3,0xeabb77);
        }
    }

    let fixed=0, locationKey;
    function backdrop(){
        // The wharf, bridge and unlit tower do not change on a kill.
        // Widen the inn framing on the reply, even though the backdrop
        // itself hasn't changed. The east threshold must fit in portrait.
        const key=chapter ? (beat===1?'departure':current().place) : -1;
        if(key===locationKey)return;
        locationKey=key;
        n=0;
        at();
        if(chapter) return landscape(current().place);
        crypt();
        fixed=n/6;
        gl.bindBuffer(gl.ARRAY_BUFFER,stone);
        gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,n),gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,actors);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    // A tapered joint between two arbitrary bones. Keep the section
    // perpendicular to the bone, with smooth key light and a cool rim.
    function link(x,z,h,X,Z,H,r,R,c,depth=1){
        const dx=X-x,dz=Z-z,dh=H-h;
        const len=Math.hypot(dx,dz,dh)||1, flat=Math.hypot(dx,dz);
        const ux=flat?dz/flat:1,uz=flat?-dx/flat:0;
        const vx=-uz*dh/len,vz=ux*dh/len,vh=-(ux*dz-uz*dx)/len;
        const shape=profiles[8]||profile(8);
        let a,b,d,l;
        for(let i=0;i<=8;i++){
            const u=shape[i].nx,v=shape[i].nz;
            const A=ux*u+vx*v*depth,B=uz*u+vz*v*depth,D=vh*v*depth;
            const k=(A*cs+B*sn)*-.53+(B*cs-A*sn)*-.39+D*.67;
            const L=.52+.56*Math.max(0,k)+.32*Math.max(0,-k)**3;
            if(i){
                vertex(x+a*r,z+b*r,h+d*r,c,l);vertex(x+A*r,z+B*r,h+D*r,c,L);vertex(X+A*R,Z+B*R,H+D*R,c,L);
                vertex(x+a*r,z+b*r,h+d*r,c,l);vertex(X+A*R,Z+B*R,H+D*R,c,L);vertex(X+a*R,Z+b*R,H+d*R,c,l);
                vertex(X,Z,H,c,1.14);vertex(X+a*R,Z+b*R,H+d*R,c,l);vertex(X+A*R,Z+B*R,H+D*R,c,L);
            }
            a=A;b=B;d=D;l=L;
        }
    }
    function boots(s,m,rise){
        const hip=21+rise*.56;
        for(const q of [-1,1]){
            const {toe,heel}=bootPose(s[15],q,m.weight,m.dodge);
            const knee=toe*.52+2+heel*.51+m.dodge*3;
            const height=11+heel+rise*.25;
            solid(q*3.7,toe+1.15,heel,4.1,7.5,2.5,0x342526,.8,7);
            link(q*3.7,toe,heel+1,q*3.6,knee,height,1.6,2.2,0x634238);
            link(q*3.6,knee,height,q*3,0,hip+1,2.1,3,0x3d4150);
            link(q*3.7,toe*.3+knee*.7,height-2,q*3.6,knee,height+1,2.25,2.5,0xa4b0ad);
            solid(q*3.6,knee,height,4.5,5,1,0xbc8849,1,7);
        }
    }
    // Revolved armour with continuously graded normals. The two shoulders
    // and the visor share a cool skylight, a warm rim and a narrow glint.
    function shell(x,z,h,rx,rz,rise,c,metal=.28){
        const count=10;
        const knot=(i,j)=>{
            const a=tau*i/count,b=.5*Math.PI*j/3;
            const u=cos(a)*cos(b),v=sin(a)*cos(b),w=sin(b);
            const X=u*cs+v*sn,Z=v*cs-u*sn;
            const sun=-.58*X-.45*Z+.68*w,eye=.6*Z+.8*w;
            const rim=Math.max(0,1-Math.abs(eye));
            const shine=Math.max(0,-.32*X+.1*Z+.94*w);
            vertex(x+rx*u,z+rz*v,h+rise*w,c,.35+.72*Math.max(0,sun)+.45*rim**3);
            const spark=metal*shine**18;
            const goldLight=Math.max(0,sun)**4;
            data[n-3]+=spark+.06*rim+.38*goldLight;
            data[n-2]+=spark+.1*rim+.18*goldLight;
            data[n-1]+=spark+.14*rim;
        };
        for(let k=0;k<count;k++)for(let j=0;j<3;j++){
            knot(k,j);knot(k+1,j);knot(k,j+1);
            if(j<2){knot(k+1,j);knot(k+1,j+1);knot(k,j+1)}
        }
    }
    // A split red silk mantle, weighted lower seam and narrow streaming
    // ribbons. Each fold trails the moving hip at a different distance.
    function travellingCoat(m,rise,twist){
        const time=m.time||0;
        const fold=(i,v)=>{
            const u=i/6,rag=1-Math.abs(u);
            const flutter=sin(time*.18+3*u-5*v)*(1+m.weight*2.6);
            const billow=twist*7+flutter+m.sway*4;
            const tail=(13+8*m.weight+6*m.dodge)*v;
            const depth=-5-tail+u*u*6+sin(i*1.85)*1.5;
            const h=(37+rise)*(1-v)+(4+m.dodge*8+3*m.weight+4*u*u+Math.abs(flutter))*v;
            const c=v>.93?0xe6a974:i%3===0?0x6e2324:0xa12b23;
            vertex(u*(6+6*v)+v*billow,depth+(1-v)*m.lean,h+rag*2,c,
                .60+.38*(1-v)+.26*cos(i*1.85)+.13*u);
        };
        for(let i=-6;i<6;i++)for(const [a,b] of [[0,.43],[.43,.78],[.78,.94],[.94,1]]){
            fold(i,a);fold(i+1,a);fold(i,b);
            fold(i,b);fold(i+1,a);fold(i+1,b);
        }
        for(const q of [-1,1]){
            const strand=(v,side)=>{
                const u=v/7;
                const trail=sin(time*.21-4*u+q)*u;
                vertex(q*(5+6*u)+trail*4+twist*u*9+side*(1.25-u),m.lean-4-u*(q<0?17:13),
                    37+rise-u*(q<0?7:12)+trail*3+side*.6,side>0?0xc73926:0x701e27);
            };
            for(let i=0;i<7;i++){
                strand(i,-1);strand(i,1);strand(i+1,1);
                strand(i,-1);strand(i+1,1);strand(i+1,-1);
            }
        }
    }
    function harness(m,rise,twist,flashed){
        const belt=21+rise*.56,neck=37+rise,lean=m.lean;
        travellingCoat(m,rise,twist);
        link(0,0,belt-7,0,0,belt+2,7.8,5,0x1f303f,.78);
        link(0,0,belt,0,lean,neck,4.8,8.6,flashed?0xff9672:0x475970,.8);
        for(let j=0;j<3;j++){
            const h=belt+2+j*3;
            for(const q of [-1,1]){
                link(0,5,h,q*(5+j),lean+1,h+2,1.45,1.8,j===2?0x99acb2:0x57687b);
                solid(q*5,1,belt-6+j*1.8,5.6,9,1.4,0x6f6a5f,.84,7);
            }
        }
        solid(0,0,belt,13.5,10,2,0x452f26,.96,9);
        solid(0,5,belt,3,1.5,2.7,0xdfae6e);
        // Ivory ruff frames the helmet and reads against wet stone.
        for(let j=0;j<13;j++){
            const a=(j-6)*.34,dx=sin(a),dz=-cos(a);
            link(dx*5,lean+dz*5,neck+1,dx*11,lean+dz*9,neck-1+(j%3)*1.2,
                2.5,.28,j%2?0xf4e6c7:0xc5baa1);
        }
        solid(0,lean,neck-1,13,12,3,0xb23228,.93,10);
        solid(0,lean+.6,neck+1,8.9,9,6.2,0x111d2b,.96,10);
        shell(0,lean,neck+6,4.7,4.8,5.9,0x374756,.76);
        for(const q of [-1,1]){
            // Swept feather crests and a shadowed eye slit.
            link(0,lean+5.6,neck+5,q*5.1,lean+2.7,neck+7.6,1.1,1.4,0xe4bb77);
            link(q*.7,lean+5.35,neck+3.8,q*3.9,lean+4,neck+5,.64,.42,0xabfff7);
            link(q*3.8,lean+3.3,neck+3.5,q*3.2,lean+4,neck+.2,1.4,.28,0x9e7848);
            for(let k=0;k<3;k++)
                link(q*4,lean+2,neck+6,q*(8+k),lean-6-k*1.3,neck+7+k*2.6,1.6,.08,k===2?0xeec77b:0x927549);
        }
        link(0,lean+4.5,neck+7,0,lean+6.5,neck+1,1.5,.32,0xe9ba68);
        const sway=2*sin((m.time||0)*.18)+twist*3;
        link(0,lean-1,neck+10,0,lean-5,neck+13,.9,1.5,0xc2382a);
        link(0,lean-5,neck+13,sway,lean-10,neck+11,1.5,.95,0xea4a31);
        link(sway,lean-10,neck+11,sway*1.5,lean-13,neck+8,.95,.12,0x8d1c23);
        const lamp=-8.4-m.sway,drop=belt-8+m.sway;
        flare(lamp,-1,drop+3,10,1,.68);
        link(-5,0,belt+1,lamp,-3,drop+6,.95,.75,0xd2a05b);
        solid(lamp,-3,drop,5,5,1.3,0xbd6528,.79,6);
        solid(lamp,-3,drop+1,4,4,4.8,0xffb342,.96,6,1.62);
        solid(lamp,-3,drop+5.8,5,5,2,0xedac50,.25,6);
    }
    // Blade sections meet along a steel spine. The tip never grows to
    // fake range. The short glint beyond it depicts the shock edge.
    function blade(x,z,h,length,slope,wide,hot){
        // Pitch the blade around the guard in its own plane. A shear
        // would stretch a short knife into a sword at rest.
        const reach=length-2, scale=1/Math.hypot(reach,slope);
        // Even a fallen courier keeps the tip clear of the floor.
        const up=Math.max((2-h)/reach,slope*scale);
        const forward=Math.sqrt(1-up*up);
        const r=wide?4.6:2.1;
        const edge=hot?(wide?0xffd693:0xc9fff9):0xe4edf2;
        link(x,z-5,h,x,z+3,h,1,1,0x683828);
        solid(x,z+2,h-.7,wide?12:7,1.9,1.7,0xe8b96a,.84,6);
        solid(x,z-5,h-1,3,3,2,gold,.86,6);
        // A folded fuller and hooked quillons follow the blade pitch.
        for(const q of [-1,1]){
            link(x+q*2,z+2,h,x+q*(wide?7:4),z+4,h+1,1.15,.3,0xdab778);
            link(x+q*.9,z+3-1.6*up,h+1.6*forward,
                x+q*.45,z+2+reach*forward*.73-1.7*up,h+reach*up*.73+1.7*forward,
                wide?.8:.45,.22,q<0?0x253746:0xa3fbef);
        }
        for(const q of [-1,1]){
            const c=q===1?edge:0x75889c;
            const point=(w,v,y,tint)=>vertex(x+w,
                z+2+v*reach*forward-y*up,h+v*reach*up+y*forward,tint);
            const tip=wide?-r*.85:0;
            const w=wide&&q<0?1.29:.84;
            point(0,0,1.2,c);point(q*r*.64,0,0,c);point(q*r*w,.79,0,c);
            point(0,0,1.2,c);point(q*r*w,.79,0,c);point(0,.79,1.4,c);
            point(0,.79,1.4,c);point(q*r*w,.79,0,c);point(tip,1,0,edge);
            point(0,0,-1,c);point(q*r*.64,0,0,c);point(q*r*w,.79,0,c);
            point(0,0,-1,c);point(q*r*w,.79,0,c);point(tip,1,0,edge);
        }
    }
    function arm(q,m,rise,X,Z,H){
        const x=q*6.5,z=m.lean,h=33+rise;
        const ex=x*.66+X*.34+q*2,ez=z*.5+Z*.5-2,eh=(h+H)*.5-3;
        link(x,z,h,ex,ez,eh,2.6,2,0x395268);
        link(ex,ez,eh,X,Z,H,2.4,1.6,0x9aa8b8);
        solid(X,Z,H-1.5,4,4,3.6,0x6d482d,.86,7);
        solid(x,z,h-2,9,10,2,0xab8654,.95,9);
        shell(x,z,h,4.8,5.3,4.9,0x385163,.64);
        link(x+q*2,z-3,h+3,x+q*6,z-6,h+6,1.1,.14,0xdbc69c);
    }
    function wield(x,z,m,rise,heavy,hand,arc,extent,ready,hot,rest){
        for(const q of [-1,1]){
            const active=heavy||q===hand;
            const out=active?extent:0;
            // Both gloves follow the same haft, four units apart.
            const idle=heavy?(rest?-.50:.38):q*(rest?.72:.63);
            const angle=idle*(1-out)+(active?arc:0);
            const grip=heavy?2*(1-out):q*(8-7*out);
            // Trail the short blades beside the hips, alternating with
            // the opposite boot rather than crossing at the speaker.
            const carry=rest?1.5-q*m.sway*3:5;
            const d=(heavy?9:carry)+out*7-(heavy&&q<0?4:0);
            const h=Math.max(3,21+rise+(heavy?ready*7:ready*2)+out*.5-m.dodge*2);
            arm(q,m,rise,grip*cos(angle)+d*sin(angle),d*cos(angle)-grip*sin(angle),h);
            if(heavy&&q<0)continue;
            at(x,z,m.yaw+angle);
            const length=heavy?20:13;
            // Raise the edge as the courier ducks into the roll.
            const plunge=out*(heavy?8:-4);
            const pitch=rest?-13+16*m.dodge:(1-out)*(heavy?6:3)+ready*5-m.dodge*4-plunge;
            blade(grip,d,h,length,pitch,heavy,hot&&active);
            at(x,z,m.yaw);
        }
    }
    // A still ending pose, independent of the last gait or dodge. Do
    // not move the simulated hero or retain an attack animation.
    function sitDown(){
        const [x,z]=current().point;
        at(x,z,Math.atan2(160-x,81-z));
        const seated={lean:2,sway:0,weight:0,dodge:0};
        for(const q of [-1,1]){
            link(3*q,0,12,4*q,8,10,3,2.4,0x3d4150);
            link(4*q,8,10,4*q,9,2,2.4,1.8,0x634238);
            solid(4*q,10,0,4.4,7,2.6,0x342526,.8,7);
            arm(q,seated,-11,4*q,11,15);
        }
        harness(seated,-11,0,false);
        at();
    }
    const pose=courierMotion();
    // Keep one upload. Append translucent silk and motes after every
    // opaque actor, then test against their depth without writing it.
    const silk=new Float32Array(6*12288);
    let threads=0;
    function wash(x,z,h,warm,light,alpha){
        silk[threads++]=ox+x*cs+z*sn;
        silk[threads++]=oz+z*cs-x*sn;
        silk[threads++]=h;
        silk[threads++]=warm;
        silk[threads++]=light;
        silk[threads++]=-Math.max(.0001,alpha);
    }
    function flare(x,z,h,size,warm,alpha){
        if(!chapter)return;
        for(let i=0;i<14;i++){
            wash(x,z,h,warm,.96,alpha);
            for(let k=i;k<=i+1;k++){
                const a=k*tau/14;
                wash(x+size*cos(a),z+.8*size*sin(a),h-.6*size*sin(a),warm,0,0);
            }
        }
    }
    function cut(start,span,reach,heavy,strength){
        if(!chapter)return;
        // A broad, translucent wake, torn along the inner edge, with
        // the polished line at the reach of the collision sector.
        const warm=heavy?1:0;
        function point(u,edge){
            const a=start+span*u;
            const width=(heavy?17:12)*strength*sin(Math.PI*u*.94);
            const r=reach-(edge===0?width*(1+.12*sin(u*42)):edge===1?width*.22:0);
            const height=heavy?21-15*u:7+8*u;
            wash(r*cos(a),r*sin(a),height,warm,edge===2?1:.05,
                 strength*(edge===0?0:edge===1?.58:.94)*Math.min(1,u*4));
        }
        for(let i=0;i<24;i++){
            const a=i/24,b=(i+1)/24;
            for(let j=0;j<2;j++){
                point(a,j);point(b,j);point(b,j+1);
                point(a,j);point(b,j+1);point(a,j+1);
            }
            if(i%3===1){
                const t=start+span*a,r=reach-(i%7+3);
                diamond(r*cos(t),r*sin(t),6+(i*7)%17,strength*(.4+a*.56),heavy?0xffcc82:0xd0fbff);
            }
        }
    }
    function knight(s,t,alpha,still) {
        const x=s[1],z=s[2], heavy=read(27), roll=read(12), attack=read(11);
        const swinging=attack&&!roll&&!s[8], hit=!!s[6];
        const aim=s[5]*tau/64, face=swinging ? Math.PI/2-aim :
            roll ? Math.atan2(s[11],s[12]) : read(45) ? Math.PI/2-read(46)*tau/64 : s[9]||s[10] ? Math.atan2(s[9],s[10]) : s[3]*1.12;
        const motion=pose(s,t,still,swinging,roll,face);
        motion.time=still?0:t;
        // Wind up only inside the existing cooldown while held. The first
        // press and a dodge cancel remain immediate simulation events.
        const ready=!still&&!roll&&s[14]&&s[13]>0&&s[13]<=3?(4-s[13]+alpha)*.22:0;
        const load=heavy?ready*4:ready*2;
        const contact=hit&&swinging&&!still?Math.max(0,1-(read(33)-attack+alpha)/3):0;
        const lift=motion.rise-(s[8]?8:0)-load*.36-contact*1.4;
        at(x,z);
        if(chapter) shadow(17);
        else{
            ring(0,0,.26,9,9,ink,0,tau,16);
            ring(0,0,.32,10,1.25,mint);
        }
        if(chapter&&read(90)){
            const a=Math.atan2(read(93),read(92)),broken=read(91);
            const drift=still?0:1-read(90)/8;
            const c=broken?0xffb35a:0x90ffff;
            // A shield that holds closes over the blow. A broken one
            // splits into two pieces and leaves an open gap.
            const gap=broken?.2+drift*.4:0;
            for(const q of [-1,1]){
                ring(0,0,12,16+drift*4,3-drift*2,c,a+q*gap+(q<0?-.68:0),.68,9);
                const b=a+q*(gap+.68),r=16+drift*7;
                diamond(r*cos(b),r*sin(b),12+drift*4,2.2-drift,c);
            }
        }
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
        at(x,z,motion.legs);
        const commit=swinging&&!still?attack/(hit?read(33):5):0;
        const rise=lift-(heavy?3.2:1.7)*commit;
        motion.lean+=commit*(heavy?4:2.5);
        boots(s,motion,rise);
        at(x,z,motion.yaw);
        const drag=swinging&&!still?sin(Math.PI*attack/(hit?read(33):5))*(heavy||read(28)?1:-1):0;
        harness(motion,rise,ready-drag,!!s[7]&&!still);
        if(s[8]||exploring()&&!swinging){
            wield(x,z,motion,rise,heavy,1,0,0,0,false,true);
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
        const recovery=swinging ? Math.min(1,phase/(hit?read(33)-1:4)) : 1;
        const swing=hand*half*(1-(1-follow)**2)*(1-recovery**3);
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
                            cut(aim-half,span,reach,true,1-q);
                            // A moving shock front bounded by the actual half disc.
                            ring(0,0,4,reach*(.43+.57*q),3*(1-q),0xffdb7c,aim-half,span,22);
                            for(let k=0;k<7;k++){
                                const angle=aim-half+(k+.5)*span/7;
                                const d=reach*(.43+.57*q);
                                const px=cos(angle)*d,pz=sin(angle)*d;
                                flare(px,pz,4,11,1,.64*(1-q));
                                link(px,pz,1,px+cos(angle)*4,pz+sin(angle)*4,
                                    3+(1-q)*(8+k%3*4),2.7,.1,k%2?0xb97444:0x71493e);
                                solid(cos(angle)*(reach-3),sin(angle)*(reach-3),.8,
                                    3,3,9*(1-q),0xffac43,.12,4,1.48);
                            }
                        }else{
                            for(const side of [0,Math.PI]){
                                cut(a+side,2.56,reach,false,1-q*.7);
                                ring(0,0,9,reach-3,3-1.8*q,mint,a+side,2.56,18,.75);
                                ring(0,0,9.6,reach-3,.95,0xe3fffa,a+side+1.5,1.06,10);
                            }
                        }
                    }
                }
            } else if(phase<(heavy?4:2.5)) {
                const c=hit?(heavy?0xffb34e:0x84fff6):0x8393aa;
                if(!still) ring(0,0,.48,reach,heavy?1.35:1,c,aim-half,2*half,32);
                // The edge is measured on the same sweep as the grip.
                // Ease the entire ribbon into the follow-through. A miss
                // leaves a narrow steel trace with no hot core.
                if(!still||phase<1){
                    const end=aim+swing,start=end-hand*half;
                    if(hit&&!still){
                        cut(start,hand*half,reach,heavy,1-.48*follow);
                        // The off edge glances down the other half of
                        // the actual sector at the first contact.
                        if(follow<1)cut(aim+hand*half,-hand*half,reach,heavy,.82*(1-follow));
                    }
                    const thickness=(hit?(heavy?3.4:2.1):.8)*(1-.62*follow);
                    ring(0,0,11,reach,thickness,c,start,hand*half,18,.85);
                    if(hit)ring(0,0,11.3,reach,.73,0xfff2cf,end-hand*half*.47,hand*half*.47,9,.5);
                }
            }
        }
        const extent=(1-recovery)**2;
        const arc=-swing+ready*(heavy?.94:-hand*.52);
        at(x,z,motion.yaw);
        wield(x,z,motion,rise,heavy,hand,arc,extent,ready,hit&&swinging&&phase<1,false);
        if(hit&&swinging&&phase<1){
            at(x,z,face-swing);
            const inner=(heavy?28:17)+extent*7,shade=heavy?0xffbd6d:mint;
            filament([[0,inner,21+rise],[0,reach,11]],heavy?1.5:.9,shade,0xfff2ca);
        }
    }

    function barHeight(big) {
        return big ? (chapter&&beat===8?68:57) : 55;
    }
    // Project the bar onto the same vertical axis as the camera. When a
    // foreground enemy overlaps the knight, park its whole label to one
    // side. Use roster order to avoid flipping sides as the hero crosses.
    const labelSides=[];
    function labelOffset(s,i) {
        if(!chapter) return 0;
        const dx=s[i+1]-s[1], y=.8*(s[i+2]-s[2])-.6*barHeight(s[i]===3);
        if(y < -27 || y > 7 || Math.abs(dx)>=21){
            labelSides[i]=0;
            return 0;
        }
        const side=labelSides[i] ||= Math.abs(dx)>9?Math.sign(dx):i===16?-1:1;
        return side*21-dx;
    }
    function foe(s,i,t,still) {
        const big=s[i]===3,x=s[i+1],z=s[i+2],wind=s[i+4],r=s[i+5];
        const frozen=s[i+7], weak=s[i+8],target=s[i+9];
        const sentinel=big&&chapter&&beat===8;
        const lane=sentinel&&read(63);
        const progress=wind?Math.max(0,1-wind/(lane?read(69):s[i+6])):0;
        const release=still?0:s[i+14]/5;
        const stagger=still?0:s[i+15]/3;
        const locked=sentinel&&(lane||read(70));
        const side=locked?Math.atan2(read(66)-read(64),read(67)-read(65)):Math.atan2(s[1]-x,s[2]-z);
        const stride=still||!s[i+12]?0:sin(t*.41);
        at(x,z);
        if(chapter) shadow(big?22:13);
        else ring(0,0,.23,big?11:7,12,ink,0,tau,16);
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
        // On the threatened side, reinforce each live boundary with a
        // split ivory arc. Keep the full red outline visible after exit.
        if(chapter&&beat===8&&wind&&!lane&&!frozen&&(read(94)&(big?2:1))){
            const bearing=Math.atan2(s[2]-z,s[1]-x);
            for(const q of [-1,1])
                ring(0,0,1.24,r,2.4,0xfff1cb,bearing+q*.32-.23,.46,7);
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
        const bone=frozen?0x9bdcff:0xc8b992, slate=frozen?0x6897c6:0x384351;
        const rim=frozen?0xc4f0ff:0xbb8657;
        const coal=frozen?0x9decff:sentinel&&read(76)?mint:wind?0xffd883:0xf58436;
        for(const q of [-1,1]){
            const foot=stride*q*3;
            solid(q*(big?5:3),foot,0,big?8:4,big?10:6,4,big?slate:0x422c30,.88,7);
            solid(q*(big?5:3),foot,3,big?7:2.6,big?7:3,8,big?slate:bone,.8,7);
            if(big)solid(q*5,foot,6,8,8,2,rim,.9,8);
        }
        if(big){
            // Pull the forearms to the furnace during the warning.
            // Unfold on release, buckle at the knees for a true opening.
            const open=sentinel&&read(76)&&!frozen?read(76)/read(78):0;
            const brace=still?0:progress*progress;
            const sink=still?0:open*6+release*4+stagger*2;
            const lean=still?0:release*5+open*4-brace*4-stagger*3;
            const chest=29-sink;
            solid(0,0,8,18,14,5,0x392e37,.74,8);
            link(0,0,11,0,lean,chest,7,12,slate,.76);
            solid(0,0,12,17,14,2,rim,.96,8);
            // Split rock plates surround a suspended ember. Counterweight
            // ribs close around it as the sentinel hauls both arms up.
            shell(0,lean+1,chest-4,13,11,11,slate,.18);
            for(const q of [-1,1])for(let j=0;j<3;j++){
                const z=lean+10-j,h=chest-j*3;
                link(q*(3-brace),z,h,q*10,lean+4,h+3,1.2,2.3,j===0?rim:0x677071);
            }
            link(0,lean+10,chest-10,0,lean+10,chest+2,1.2,4,coal);
            link(0,lean+12,chest-7,0,lean+12,chest,1,2,0xffefbe);
            for(const q of [-1,1]){
                const raised=brace*(lane?12:20);
                const handX=q*(16-brace*9+open*3);
                const handZ=lean+7+release*10+brace*3-open*5;
                const handH=10+raised-release*5-stagger*3-open*3;
                link(q*10,lean,chest-2,handX,handZ,handH,3.7,4,0x534356);
                solid(q*11,lean,chest-4,12,14,5,slate,.95,8);
                solid(q*11,lean,chest,13,15,1.6,rim,.96,8);
                shell(q*12,lean,chest+1,9,10,7,slate,.42);
                for(let j=0;j<3;j++){
                    link(q*(10+3*j),lean-2,chest+4-j,q*(14+5*j),lean-7,chest+12-j*2,
                        3.3,.08,j===1?rim:0x566373);
                    link(handX+(j-1)*3,handZ+4,handH+1,handX+(j-1)*3,handZ+6,handH-5,1.5,1,0x868482);
                }
                solid(handX,handZ,handH-4,9,10,8,0x463844,1.14,7);
                solid(handX,handZ,handH,10,11,2,coal,.88,8);
                solid(handX,handZ,handH+4,11,11,3,rim,.68,7);
                if(sentinel){
                    // Broken branches grow from both shoulder bells.
                    link(q*8,lean-4,chest+5,q*14,lean-8,chest+18,3.1,1.6,rim);
                    link(q*14,lean-8,chest+18,q*12,lean-7,chest+27,1.6,.08,bone);
                    link(q*12,lean-6,chest+14,q*20,lean-6,chest+20,1.8,.12,bone);
                    solid(q*12,lean,chest+7,5,6,2,coal,.86,7);
                }
            }
            shell(0,lean+5,chest+4,7.5,7.2,9,slate,.38);
            for(const q of [-1,1]){
                link(q*.45,lean+11,chest+6,q*6,lean+9,chest+9,1.1,1.2,coal);
                link(q*5,lean+8,chest+10,q*4,lean+11,chest+1,1.6,.34,rim);
            }
            link(0,lean+10,chest+9,0,lean+14,chest+1,2,.28,0xb79c70);
        } else {
            // Ragged pilgrim: a ribbed cuirass, bone mask and paired
            // hooked antlers. Cloth, helm and off-hand follow the stride.
            const bow=wind?progress*2:stride*.45;
            const spine=n;
            mantle(9,22,4,stride*2.8,0x261d32,0x6c2833,0xb06448);
            link(0,0,8,0,bow+2,21,4,7.4,0x2f2933,.76);
            solid(0,0,11,12,9,2,0x824736,.9,8);
            for(const q of [-1,1]){
                for(let j=0;j<3;j++)
                    link(q*.45,5+bow,14+j*2,q*(4+j),bow+2,15+j*2,1,1.2,bone);
                shell(q*6,bow,19,4.4,4.8,3.8,frozen?slate:0x632734);
                link(q*6,bow,21,q*10,-3,27,2,.12,bone);
                link(q*3,bow,27,q*8,-4,32,1.9,1,bone);
                link(q*8,-4,32,q*7,-5,38,1,.06,bone);
                link(q*7,-3,31,q*11,-3,34,1,.1,bone);
            }
            const head=bow+3;
            shell(0,head,24,4.4,5.2,6.7,0x42393c,.11);
            link(0,head+5,26,0,head+1,30,2.6,.87,bone);
            for(const q of [-1,1]){
                link(q*3,head+1,30,q*4,head+3,24,.8,1.5,bone);
                link(q*3,head+3,29,q*.4,head+5,25,.83,1.2,bone);
            }
            solid(0,head+2,20,8,6,6,bone,1.25,7);
            for(const q of [-1,1]){
                link(q*.6,head+5.1,24,q*3.8,head+4,26,1.5,1.3,0x1c1b28);
                link(q,head+6.3,24,q*3.4,head+5,25.6,.59,.45,frozen?mint:0xff4e32);
                link(q*2.8,head+4,24,q*2,head+5,18,1.1,.2,bone);
            }
            link(0,head+5,26,0,head+8,20,1.3,.15,0xa18f75);
            link(-6,0,18,-9,6,12,1.9,1.3,bone);
            // Draw back past the shoulder, cut across the body and recover.
            // Only a resolved strike supplies release, never an interruption.
            const cut=frozen?0:release;
            const draw=still?0:progress;
            const hx=6+draw*4-cut*8, hz=4+cut*5, h=12+progress*8-stagger*3-cut*3;
            const elbow=[8+draw*3-cut*4,1+cut*4,13+draw*4];
            link(5,1,18,...elbow,1.7,1.4,bone);
            link(...elbow,hx,hz,h,1.4,1.1,bone);
            solid(hx,hz,h-1,3,3,3,slate,1,6);
            solid(hx,hz+1,h,6,2,2,rim);
            const edge=[hx+draw*6-cut*6,hz+10-draw*10,h+draw*6];
            const tip=[hx-2+draw*6-cut*8,hz+16-draw*20,h+2+draw*12];
            filament([[hx,hz,h],edge,tip],1.3,rim,wind?0xff773a:0xedc99d);
            if(cut>.4){
                const sweep=[[14,0,31],[14,11,26],[8,19,19],tip];
                filament(sweep.slice(3-Math.round(cut*3)),cut*1.35,0xbd432c,0xffd18b);
            }
            solid(-8,7,6,11,3,12,0x542638,.75,6);
            link(-8,8,6,-8,10,17,1.4,1.8,rim);
            link(-11,9,13,-5,9,13,.94,.94,bone);
            // Stretch the ribcage between hips and jaw, keeping the
            // planted feet and the height of the mask itself unchanged.
            for(let j=spine+2;j<n;j+=6)data[j]+=Math.min(6,Math.max(0,(data[j]-9)*.51));
        }
        at(x,z);
        if(!still&&s[i+13]&&!frozen){
            ring(0,0,1,big?12:9,1.6,0xffdfac,0,tau,8);
        }
        const bar=barHeight(big), color=frozen?0x8ae2ff:weak?gold:0xff6555;
        const offset=labelOffset(s,i);
        if(offset){
            link(0,0,bar-3,offset,0,bar,.55,.55,0xcc9b74);
            at(x+offset,z);
        }
        solid(0,0,bar,19,4,.45,ink);
        solid(-8+8*s[i+3],0,bar+.5,16*s[i+3],2.15,.5,color);
        at(x,z);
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
        at(x+offset,z);
        if(target===1) for(const q of [-1,1]) diamond(11*q,0,bar+.3,1.8,gold);
        if(target===2) for(const q of [-1,1])
            filament([[13*q,0,bar-2],[10*q,0,bar+1],[13*q,0,bar+4]],.82,0x258e8d,mint);
        if(wind && !frozen) {
            // Two jaws close above the health bar even when another actor
            // hides the floor. Use simulation ticks so pause holds the cue.
            const closing=wind<=5, tip=closing?0xfff4ce:0xffb45e;
            const gap=8*(1-progress);
            solid(0,0,bar+4,19,3,1.4,ink);
            for(const q of [-1,1]){
                const width=9-gap;
                solid(q*(gap+width/2),0,bar+5,width,2,1.3,closing?0xff7843:0xe28932);
                diamond(q*gap,0,bar+6,1.5,tip);
            }
            if(closing) filament([[-3,0,bar+11],[0,0,bar+7],[3,0,bar+11]],1.1,0xff532a,tip);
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
        const arc=(points,w)=>filament(points,strength*w*.78,0x87b5d6,0xf2ffff);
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
        arc(root,from?1.52:2.04);
        if(!still)for(let j=0;j<root.length-1;j++){
            const [u,v,h]=root[j],[U,V,H]=root[j+1];
            flare((u+U)/2,(v+V)/2,(h+H)/2,14,0,.43*strength);
        }
        if(!still){
            flare(0,4,17,27,0,.72*strength);
            for(let k=0;k<5;k++){
                const a=k*tau/5+age*.27,x=cos(a),z=sin(a);
                arc([[0,0,2],[x*8,z*8,3],[x*11-z*4,z*11+x*4,2],[x*19,z*19,1]],.9);
            }
        }
        arc([root[4],[-3*q,0,50],[-2*q,0,42],[-10*q,0,36]],1.12);
        arc([root[3],[24*q,0,72],[22*q,0,63],[31*q,0,51]],1.24);
        ring(0,0,.72,still?13:10+age*11,strength*2,0x7ccaff,0,tau,8);
        if(!still)for(const side of [-1,1])
            arc([[0,0,18],[side*8,2,21],[side*12,4,10],[side*16,6,12]],1.1);
    }
    // A defeated armour shell falls apart, releasing one ember. The
    // simulation owns the location and lifetime, including double kills.
    function releaseEmber(x,z,age,still,armoured) {
        const life=1-age;
        at(x,z);
        if(!still){
            const fall=Math.min(1,age*1.8);
            const d=(armoured?9:4)+8*fall, h=1+(armoured?20:11)*(1-fall*fall);
            if(armoured){
                shadow(17*life);
                for(const q of [-1,1]){
                    link(q*d,1,h,q*(d+6*life),-2,h+10*life,3*life,.3*life,0xc8986c);
                    solid(q*d,1,h,11*life,11*life,5*life,0x464455,.7,8);
                }
                solid(0,0,1,13*life,10*life,h,0x393441,1.26,7);
            }
            for(const q of [-1,1]){
                solid(q*d,2,h,7*life,6*life,5*life,0x715359,.64,6);
                solid(q*d,2,h+5*life,6*life,6*life,1.4*life,0xffbe62,.83);
            }
            solid(0,-3,2+h*1.25,9*life,8*life,7*life,0x88707a,.71,6);
            for(const side of [0,Math.PI]){
                ring(0,0,.58,5+10*fall,1.5*life,0xdf975b,side+age,2.14,9,.75);
            }
        }
        const rise=still?22:12+age*29;
        const size=still?4:Math.min(5,13*life);
        const drift=still?0:sin(age*Math.PI)*3;
        filament([[0,3,rise-4],[drift,3,rise+size],[drift,3,rise+size*2]],
            size*.34,0xe28432,0xffefb4);
        diamond(drift,3,rise+size*2,size*.58,0xffda85);
        if(!still) for(const q of [-1,1])
            diamond(q*(3+age*6),4,rise-4,life*2.5,0xffe897);
    }
    function effect(s,i,t,still) {
        const kind=s[i],age=s[i+5]?s[i+4]/s[i+5]:0,r=s[i+3];
        const x=s[i+1],z=s[i+2];
        at(x,z);
        if(kind===11){
            const actor=s[i+1],hp=s[actor+3],loss=s[i+2];
            const width=16*Math.min(1-hp,loss)*(still?1:s[i+3]);
            at(s[actor+1]+labelOffset(s,actor),s[actor+2]);
            solid(-8+16*hp+width/2,0,barHeight(s[actor]===3)+.5,width,2.15,.5,0xffe7ab);
        } else if(kind===4) {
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
            // A shallow fan for twins, a broader shower for the cleaver.
            // Work in world axes: filament supplies its own view-facing normal.
            const heavy=read(27),critical=r===10, c=critical?gold:heavy?0xffa245:mint;
            const axis=Math.atan2(s[i+7],s[i+6]), life=1-age;
            flare(0,9,17,(critical?24:heavy?19:16)*life,heavy||critical?1:0,.88*life);
            // Opposed splinters mark the exact collision. Only the
            // directional spray travels with the incoming blow.
            if(age<.46)for(let k=0;k<6;k++){
                const a=axis+k*tau/6+.6;
                const d=(k%3?9:19)*(1-age*2);
                const q=cos(a),w=sin(a);
                vertex(-w,10+.8*q,17-.6*q,c);
                vertex(w,10-.8*q,17+.6*q,0xfff3b9);
                vertex(d*q,10+.8*d*w,17-.6*d*w,0xfffbe5);
            }
            const count=heavy?9:6;
            for(let k=0;k<count;k++){
                const side=k-(count-1)*.5, a=axis+side*(heavy?.65:.58);
                const d=2+age*(heavy?16:12), e=d+life*(critical?14:heavy?11:8);
                const rise=(k%2?9:-4)+side, h=16+rise*age-10*age*age;
                filament([[cos(a)*d,5+sin(a)*d,h],
                    [cos(a)*e,5+sin(a)*e,h+life*rise*.52]],
                    (heavy?1.65:1.22)*life,c,0xfff4dc);
            }
            if(critical)diamond(0,7,18,4*life,0xfff5c2);
        } else if(kind===6) lightning(s,i,age,still);
        else if(kind===7){
            const radius=still?r:r*Math.min(1,.23+age*1.3);
            ring(0,0,.72,radius,2.1-age,0xafedff,0,tau,12);
            for(let k=0;k<12;k++){
                const a=k*tau/12;
                const h=still?5:4+sin(age*Math.PI)*(k%2?6:13);
                solid(cos(a)*radius,sin(a)*radius,1,4,4,h,0x92c7e7,.03,5,1.14);
            }
        } else if(kind===8) {
            if(!still)ring(0,0,.7,r*age,3-age*2,0xff8b4b,0,tau,12);
        } else if(kind===10) {
            releaseEmber(x,z,Math.max(0,(s[i+4]-1+t-read(14))/s[i+5]),still,r===14);
        } else if(kind===9) {
            at(x,z+16);
            solid(0,0,25,2,9,1,mint);
            solid(0,0,25,9,2,1,mint);
        }
    }
    function resize(){
        const scale=Math.min(2,window.devicePixelRatio||1);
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
        // Interrupted attacks give a shield only inside the inner band.
        // Leave gaps so an enemy's red warning stays legible.
        const guard=read(82);
        if(guard){
            at(s[1],s[2]);
            const radius=read(83),shade=guard===1?0xd0aa77:guard===2?gold:guard===3?mint:0xff8661;
            for(let k=0;k<8;k++)
                ring(0,0,.69,radius,guard===1?1:1.9,shade,k*tau/8-.21,.42,5);
        }
        const lift=read(50),life=read(51),wind=read(52),after=read(53);
        if(!(lift||life||wind||after))return;
        const x=read(72)/256,z=read(73)/256,r=read(60),step=read(62);
        const color=step?0xe7bbeb:0x99e5d9;
        at();
        if(lift||life||wind){
            ring(x,z,.66,r,wind?2:1,color,0,tau,56);
            if(read(75)&&r>36)for(let i=0;i<8;i++)
                ring(x,z,.72,r-2,1.5,gold,i*tau/8-.11,.22,4);
            const q=still?1:Math.min(1,(3-lift+alpha)/3);
            const X=x+(read(56)-x)*(1-q),Z=z+(read(57)-z)*(1-q);
            const H=1+24*sin(Math.PI*q);
            lantern(X,Z,H);
            flare(X,Z+4,H+6,16,1,.84);
            if(!still){
                const time=read(14)+alpha;
                for(let i=0;i<9;i++){
                    const a=i*tau/9+time*.09;
                    const v=(time/23+i*.39)%1;
                    const d=5+v*9;
                    diamond(X+d*cos(a),Z+d*sin(a),H+3+v*16,1.45*(1-v),0xffdf91);
                }
                if(lift){
                    const path=[];
                    for(let i=0;i<=5;i++){
                        const f=Math.max(0,q-i*.065);
                        path.push([x+(read(56)-x)*(1-f),z+(read(57)-z)*(1-f),7+24*sin(Math.PI*f)]);
                    }
                    filament(path,1.4,0xf39e46,0xfff1a6);
                }
            }
        }
        if(after&&read(58)){
            ring(x,z,2,r*(still?1:.5+after/14),1+after*.25,0xffe3a2);
        }
        if(life||read(59)){
            const d=Math.hypot(x-s[1],z-s[2]);
            at(s[1],s[2],Math.atan2(x-s[1],z-s[2]));
            solid(0,d/2,2,1,d,.1,color);
            // Two strands twist around the directional chevrons.
            if(!still&&d>9){
                const time=(read(14)+alpha)*(step?-1:1);
                for(const side of [-1,1]){
                    const path=[];
                    for(let j=0;j<=22;j++){
                        const u=j/22,a=u*tau*2+time*.21;
                        path.push([side*2.8*sin(a)*sin(Math.PI*u),d*u,5+side*1.8*cos(a)]);
                    }
                    filament(path,.57,side>0?0xe5aa62:color,0xfff7cf);
                }
            }
            for(let y=12;y<d-6;y+=14){
                for(const side of [-1,1]){
                    vertex(0,y+3*(step?1:-1),2.4,0xffffff);
                    vertex(0,y-2*(step?1:-1),2.4,color);
                    vertex(side*4,y-2*(step?1:-1),2.4,color);
                }
            }
        }
    }
    // Frame all active threats. Keep an explicit gutter for warning rings
    // and the lamp destination. No zoom oscillation on isolated impacts.
    const arena=canvas.parentElement, plate=$('stage');
    let lastFrame='',cameraKey=-1,centre=160,zoom=1,clock=-1;
    function compose(s,t,still){
        if(!chapter)return;
        const fight=current().fight&&!earnedPath(), talk=beat===0;
        if(!fight&&!talk){
            if(lastFrame){
                plate.style.transform=arena.style.transform='';
                lastFrame='';cameraKey=-1;
            }
            return;
        }
        const portrait=innerHeight>innerWidth;
        let left=s[1]-26,right=s[1]+26;
        const include=(x,r)=>{left=Math.min(left,x-r);right=Math.max(right,x+r)};
        for(let i=16;s[i];i+=16)if(s[i]<=3){
            const gutter=s[i]===3?31:20;
            include(s[i+1],Math.max(gutter,s[i+5]+2));
        }
        if(talk)include(112,18);
        if(read(36))include(read(37),13);
        if(read(63)){
            include(read(64),read(68)+2);
            include(read(66),read(68)+2);
        }
        if(read(50)||read(51)||read(52))include(read(72)/256,read(60)+1);
        left=Math.max(44,left);right=Math.min(276,right);
        const desired=still?1:portrait?(talk?1.52:1.62):(talk?1.08:1.12);
        const limit=Math.min(desired,232/(right-left));
        const reset=beat!==cameraKey||t<clock||t===0||still;
        const lag=reset?1:1-Math.exp(-.13*Math.max(0,t-clock));
        zoom=Math.min(limit,zoom+(desired-zoom)*lag);
        const half=116/zoom;
        const target=Math.min(276-half,Math.max(44+half,(left+right)/2));
        centre=Math.max(right-half,Math.min(left+half,centre+(target-centre)*lag));
        centre=Math.min(276-half,Math.max(44+half,centre));
        const pan=(160-centre)*zoom*100/232;
        const transform='translate(calc(-50% + '+pan.toFixed(2)+'%),-50%) scale('+zoom.toFixed(3)+')';
        if(lastFrame!==transform){
            arena.style.transform=transform;
            // The floor follows the pan, but keep the distant horizon
            // visible above the playfield in portrait.
            plate.style.transform='translate(calc(-50% + '+(pan*.59).toFixed(2)+'%),-50%) scale('+
                (1+(zoom-1)*.61).toFixed(3)+',1)';
            lastFrame=transform;
        }
        cameraKey=beat;clock=t;
    }
    let follow;
    function render(scene,alpha,still) {
        const t=read(14)+alpha;
        backdrop();
        compose(scene,t,still);
        // The quiet ending keeps its shared pan for scenery and cast.
        if(chapter && current().place==='驿站' && beat===11){
            const pan=Math.max(-20,Math.min(20,(160-scene[1])*140/(eye*2)));
            if(follow!==pan) $('field').style.setProperty('--follow',pan+'%');
            follow=pan;
        }
        n=0;threads=0;
        if(chapter&&!exploring())groundSigns(scene,alpha,still);
        if(chapter&&beat===11&&mode==='win')sitDown();
        else knight(scene,t,alpha,still);
        for(let i=16;scene[i];i+=16){
            if(scene[i]<=3) foe(scene,i,t,still);
            else effect(scene,i,t,still);
        }
        objective(t,still);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        if(fixed) draw(stone,fixed);
        gl.bindBuffer(gl.ARRAY_BUFFER,actors);
        const translucent=Math.min(threads,silk.length,Math.floor((data.length-n)/18)*18);
        if(translucent)data.set(silk.subarray(0,translucent),n);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,n+translucent));
        draw(actors,n/6);
        if(translucent){
            gl.depthMask(false);
            gl.drawArrays(gl.TRIANGLES,n/6,translucent/6);
            gl.depthMask(true);
        }
    }
    return {render,resize};
}
