// The contact half of each 24-unit cycle cancels ground displacement.
// The swing half lifts the toe and returns it to the next contact point.
function bootPose(distance,side,weight,dodge){
    const u=((distance+24+(side<0?12:0))%24)/12;
    const flight=Math.max(0,u-1);
    const travel=u<1?6-12*u:12*flight*flight*(3-2*flight)-6;
    const offset=travel*weight+side*(1-weight)*2.4;
    const lift=weight*4.3*Math.sin(Math.PI*flight);
    return {toe:offset*(1-dodge)+dodge*side*6,heel:lift+dodge*(side>0?1:4)};
}

// Smooth the shoulders only. The contact axis and the travel direction
// are independent. Repeated paints within a tick must not advance a turn.
function courierMotion(){
    let last=-1, yaw=0;
    return function(s,t,still,attack,roll,face){
        const walk=read(79)||read(80)?Math.atan2(read(79),read(80)):face;
        const legs=roll?face:walk;
        const target=attack||roll||read(45)||!read(81)?face:walk;
        const dt=t-last;
        if(last<0||t===0||dt<0||attack||roll||read(45)||still) yaw=target;
        else yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-dt*.94));
        last=t;
        const weight=still||roll?0:read(81)/3;
        const stride=s[15]*Math.PI/12;
        const dodge=roll?still?.28:Math.sin((9-roll)*Math.PI/9):0;
        const breath=still?0:Math.sin(prev*.0035)*(1-weight)*.62;
        const rise=breath+weight*(.91*Math.sin(2*stride)-1.3)-dodge*9;
        return {legs:weight?legs:yaw,yaw,weight,dodge,rise,
            sway:weight*Math.cos(stride), lean:weight*3.2+dodge*6};
    };
}
