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
            tint = rgb;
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
