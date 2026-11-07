import{_ as e,a as t,c as n,d as r,i,l as a,m as o,n as s,o as c,p as l,s as u,u as d,x as f,y as p}from"./chunk-h3c-r4Xo.js";import{r as m,t as h}from"./chunk-BL_QhdvL.js";var g=Math.PI*2,_=(e,t,n)=>Math.min(n,Math.max(t,e)),v=(e,t)=>(e%t+t)%t;function y(e,t,n){let r=v(t-e,n);return r>n/2?r-n:r}var b=class{rx;rz;samples;length;lengths;constructor(e,t,n=720){this.rx=e,this.rz=t,this.samples=n,this.lengths=new Float64Array(n+1);let r=0,i=t,a=0;for(let o=1;o<=n;o++){let s=o/n*g,c=e*Math.sin(s),l=t*Math.cos(s);a+=Math.hypot(c-r,l-i),this.lengths[o]=a,r=c,i=l}this.length=a}param(e){let t=v(e,this.length),n=0,r=this.samples;for(;r-n>1;){let e=n+r>>1;this.lengths[e]<=t?n=e:r=e}let i=this.lengths[r]-this.lengths[n];return(n+(i>0?(t-this.lengths[n])/i:0))/this.samples*g}at(e){let t=this.param(e),n=Math.sin(t),r=Math.cos(t),{rx:i,rz:a}=this;return{x:i*n,z:a*r,normal:Math.atan2(n/i,r/a),radius:(i*i*r*r+a*a*n*n)**1.5/(i*a)}}};function x(e,t=.68){let n=e/(Math.PI*(3*(1+t)-Math.sqrt((3+t)*(1+3*t))));return new b(n,n*t)}var S=3,C=2,w=14,T=100,E=60,D=12.4;function O(e){let t=Math.abs(e);return t/C-S/4*Math.log(1+C*t/S)}var k=class{spacing;position;velocity=0;mode=`rest`;target;brake=1;trail=[];constructor(e,t=0){this.spacing=e,this.position=t,this.target=t}get holding(){return this.mode===`held`}get resting(){return this.mode===`rest`}get destination(){return this.mode===`glide`||this.mode===`detent`||this.mode===`rest`?this.target:this.slot(this.position)}slot(e){return Math.round(e/this.spacing)*this.spacing}grab(e){let t=Math.abs(this.velocity);return this.mode=`held`,this.velocity=0,this.trail=[{time:e,position:this.position}],t}drag(e,t){if(this.mode===`held`)for(this.position=e,this.trail.push({time:t,position:e});this.trail.length>2&&t-this.trail[0].time>T;)this.trail.shift()}release(e){if(this.mode!==`held`)return;let t=this.trail[0],n=this.trail[this.trail.length-1],r=n.time-t.time,i=e-n.time<=E&&r>8?(n.position-t.position)/(r/1e3):0;this.trail=[],this.throw(_(i,-14,w))}push(e){this.pushTo(this.destination+e*this.spacing)}pushTo(e){if(this.mode===`held`)return;let t=e-this.position,n=1.4+1.6*Math.abs(t),r=Math.sign(this.velocity)===Math.sign(t)?Math.abs(this.velocity):0;this.velocity=_(Math.sign(t)*Math.max(n,r),-14,w),this.settle(this.slot(e))}throw(e){this.velocity=e,this.settle(this.slot(this.position+Math.sign(e)*O(e)))}settle(e){this.target=e;let t=e-this.position;Math.abs(t)<1e-6&&Math.abs(this.velocity)<.001?(this.mode=`rest`,this.position=e,this.velocity=0):t*this.velocity>0?(this.brake=O(this.velocity)/Math.abs(t),this.mode=`glide`):this.mode=`detent`}step(e){if(e<=0||this.mode===`held`||this.mode===`rest`)return;let t=Math.ceil(e*240),n=e/t;for(let e=0;e<t&&!this.resting;e++)if(this.mode===`glide`){let e=Math.sign(this.velocity),t=this.velocity-e*this.brake*(S+C*Math.abs(this.velocity))*n,r=this.position+t*n;t*e<=0||(this.target-r)*e<=0?this.stop():(this.velocity=t,this.position=r)}else this.velocity+=(-60*(this.position-this.target)-D*this.velocity)*n,this.position+=this.velocity*n,Math.abs(this.position-this.target)<1e-4&&Math.abs(this.velocity)<.001&&this.stop()}stop(){this.mode=`rest`,this.position=this.target,this.velocity=0}},A=3.6,j=1.5,M=1.2,N=.55,P=class{angle=0;speed=0;step(e,t){if(e<=0)return;let n=Math.ceil(e*240),r=e/n;for(let e=0;e<n;e++){let e=-3.6*A*Math.sin(this.angle)-j*this.speed-t/M*Math.cos(this.angle);this.speed+=e*r,this.angle+=this.speed*r,Math.abs(this.angle)>N&&(this.angle=Math.sign(this.angle)*N,this.speed*=-.3)}}},F=1.6,I=2.13,L=1.5,R=.3,z=-1.23,B=-.5,V=6.5,H=6,U=8,W=e=>new f(...[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)/255)),G=`
  uniform float uTime;
  uniform float uPhase;
  uniform float uCalm;
  uniform float uBend;
  uniform float uFlare;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vUv = uv;
    vec3 p = position;
    float hang = 1.0 - uv.y;                            // 0 at the hanger, 1 at the hem
    float across = p.x / ${(F/2).toFixed(3)};
    float ripple = (sin(p.x * 3.0 + uTime * 1.2 + uPhase) * 0.035 * hang * hang
                  + sin(p.y * 4.2 - uTime * 1.6 + uPhase * 1.7) * 0.02 * hang) * uCalm;
    // A garment has a body: rounded across, not a board. The hem trails the swing and the rail's travel.
    p.z += 0.09 * (1.0 - across * across) + ripple + uFlare * hang * hang + abs(uBend) * hang * 0.25;
    p.x += uBend * hang * hang;
    vShade = ripple * 4.0 - across * 0.045;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,K=`
  precision highp float;
  uniform sampler2D uMap;
  uniform float uImageAspect;
  uniform float uHover;
  uniform float uLight;
  uniform float uSheen;
  uniform float uFog;
  uniform float uBlur;
  uniform vec3 uFogColor;
  varying vec2 vUv;
  varying float vShade;
  float roundedBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // One quiet look for photos shot in different light: each picture's mean brightness (its last mip level) is pulled
  // part-way to a shared level, saturation is eased, a warm cream cast added, blacks lifted and whites softened.
  vec3 grade(vec3 c, vec3 mean) {
    float m = dot(mean, vec3(0.299, 0.587, 0.114));
    c *= clamp(mix(1.0, 0.56 / max(m, 0.05), 0.5), 0.86, 1.22);
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(l), c, 0.86) * vec3(1.03, 1.0, 0.95);
    return 0.035 + c * 0.94;
  }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(${F.toFixed(3)}, ${I.toFixed(3)});
    float d = roundedBox(p, vec2(${(F/2).toFixed(3)}, ${(I/2).toFixed(3)}), 0.07);
    float alpha = 1.0 - smoothstep(-0.005, 0.005, d);
    if (alpha < 0.01) discard;
    vec3 mean = texture2D(uMap, vec2(0.5), 14.0).rgb;
    vec3 color;
    if (gl_FrontFacing) {
      // Every photo fills the same 3:4 panel. Tall photos are cropped towards the top, keeping head and shoulders.
      float panelAspect = ${(F/I).toFixed(4)};
      vec2 uv = vUv - 0.5;
      if (uImageAspect > panelAspect) uv.x *= panelAspect / uImageAspect;
      else { float f = uImageAspect / panelAspect; uv.y = uv.y * f + (1.0 - f) * 0.18; }
      color = grade(texture2D(uMap, uv + 0.5, uBlur).rgb, mean) * (0.95 + vShade) * uLight;
      // A soft band of light that slides over the cloth as it turns past the key light.
      color += exp(-pow((vUv.x * 0.8 + vUv.y * 0.3 - 0.15 - uSheen) * 3.0, 2.0)) * 0.06 + 0.03 * uHover;
    } else {
      // The reverse of the cloth: the same garment seen from behind, mirrored, soft and in shade.
      color = grade(texture2D(uMap, vec2(1.0 - vUv.x, vUv.y), uBlur + 1.5).rgb, mean) * (0.66 + vShade) * uLight;
    }
    color = mix(color, uFogColor, uFog);
    gl_FragColor = vec4(color + (noise(gl_FragCoord.xy) - 0.5) / 255.0, alpha);
  }
`,q=`
  precision highp float;
  uniform float uOpacity;
  varying vec2 vUv;
  float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 q = (vUv - 0.5) * 2.0;
    float a = uOpacity * exp(-dot(q, q) * 3.2);
    gl_FragColor = vec4(0.1, 0.06, 0.03, clamp(a + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0));
  }
`,J=class extends h{callbacks;rail;spin;hangers=[];raycaster=new o;hovered=null;front=-1;press=null;pointerType=`mouse`;wheelTimer=0;idle=0;lastPosition;speed=0;accel=0;lookAt=new f;label;labelPoint=new f;constructor(a,o,h,g,_={}){super(a,34),this.callbacks=h,this.label=_.label??null,this.rail=x(Math.max(o.length*1.8,19));let y=this.rail.length/o.length;this.spin=new k(y,-v(_.start??0,o.length)*y),this.lastPosition=this.spin.position,this.scene.add(new s(16777215,1.5));let b=new c(16777215,1.6);b.position.set(Math.sin(B)*8,7,Math.cos(B)*8),this.scene.add(b),this.scene.fog=new u(g.ground,10,16);let S=new r({color:g.rail,metalness:.55,roughness:.32}),C=Array.from({length:96},(e,t)=>{let n=this.rail.at(t/96*this.rail.length);return new f(n.x,L,n.z)});this.scene.add(new d(new p(new i(C,!0),240,.018,8,!0),S));for(let e of[-1,1]){let n=new d(new t(.007,.007,10,6),S);n.position.set(e*this.rail.rx,6.5,0),this.scene.add(n)}let w=new p(new i([new f(0,-.26,0),new f(0,-.14,.01),new f(0,-.03,.045),new f(0,.035,.033),new f(0,.05,0),new f(0,.032,-.033),new f(0,-.005,-.038)]),24,.0075,6,!1),T=new t(.008,.008,F*.8,6);T.rotateZ(Math.PI/2),T.translate(0,-.26,0);let E=new l(F,I,16,20);E.translate(0,-2.13/2-R,0);let D=new l(F*1.6,1);D.rotateX(-Math.PI/2);let O=W(g.ground);o.forEach((t,r)=>{let i=new e({vertexShader:G,fragmentShader:K,transparent:!0,side:2,uniforms:{uMap:{value:m(t.texture,e=>{i.uniforms.uImageAspect.value=e})},uTime:{value:0},uPhase:{value:r*1.37},uCalm:{value:1},uBend:{value:0},uFlare:{value:0},uImageAspect:{value:.75},uHover:{value:0},uLight:{value:1},uSheen:{value:0},uFog:{value:0},uBlur:{value:0},uFogColor:{value:O}}}),a=new d(E,i);a.userData.index=r;let o=S.clone();o.transparent=!0;let s=new n;s.add(new d(w,o),new d(T,o),a);let c=new n;c.add(s);let l=new e({transparent:!0,depthWrite:!1,uniforms:{uOpacity:{value:0}},fragmentShader:q,vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}),u=new d(D,l);u.renderOrder=-1,this.scene.add(c,u),this.hangers.push({item:t,index:r,slot:c,swing:s,cloth:a,material:i,metal:o,shadow:u,shadowMaterial:l,along:new P,across:new P,hover:0})});let A=this.renderer.domElement;A.addEventListener(`pointerdown`,this.onDown),A.addEventListener(`pointermove`,this.onMove),A.addEventListener(`pointerup`,this.onUp),A.addEventListener(`pointercancel`,this.onCancel),A.addEventListener(`wheel`,this.onWheel,{passive:!1}),this.startLoop()}onResize(e,t){let n=e/t,r=n>1.15,i=Math.tan(a.degToRad(this.camera.fov/2)),o=Math.max(I/(2*i*(r?.46:.45)),F/(2*i*n*.5))+this.rail.rz,s=(this.rail.rx+.6)/(i*n),c=r?Math.max(o,Math.min(s,o*1.12)):o;this.camera.position.set(0,2.12,c),this.lookAt.set(0,1.2-I*.5-(r?.5:.64),0),this.camera.lookAt(this.lookAt);let l=this.scene.fog;l.near=c-this.rail.rz*.1,l.far=c+this.rail.rz*1.5}unitsPerPixel(){let e=this.camera.position.distanceTo(new f(0,1.2-I/2,this.rail.rz)),t=this.renderer.domElement.clientHeight||1;return 2*e*Math.tan(a.degToRad(this.camera.fov/2))/t}nudge(e){this.idle=-6.5,this.spin.push(e)}garmentAt(e){let t=this.renderer.domElement.getBoundingClientRect();return this.pointer.set((e.clientX-t.left)/t.width*2-1,-((e.clientY-t.top)/t.height)*2+1),this.hit()}hit(){this.raycaster.setFromCamera(this.pointer,this.camera);let e=this.raycaster.intersectObjects(this.hangers.map(e=>e.cloth))[0];return e?e.object.userData.index:null}onDown=e=>{if(e.pointerType===`mouse`&&e.button!==0)return;this.pointerType=e.pointerType;let t=this.garmentAt(e),n=this.spin.grab(e.timeStamp)>1.5;this.press={id:e.pointerId,x:e.clientX,start:this.spin.position,moved:0,garment:t,caught:n,type:e.pointerType},this.renderer.domElement.setPointerCapture?.(e.pointerId),this.idle=-6.5};onMove=e=>{this.pointerType=e.pointerType;let t=this.press;t&&t.id===e.pointerId&&(t.moved=Math.max(t.moved,Math.abs(e.clientX-t.x)),this.spin.drag(t.start+(e.clientX-t.x)*this.unitsPerPixel(),e.timeStamp))};onUp=e=>{let t=this.press;if(!t||t.id!==e.pointerId||(this.press=null,this.spin.release(e.timeStamp),t.moved>=H||t.caught||t.garment===null))return;let n=this.hangers[t.garment];t.type===`mouse`||t.garment===this.front?this.callbacks.onOpen(n.item):this.spin.pushTo(this.spin.position-y(0,this.arcOf(t.garment),this.rail.length))};onCancel=e=>{this.press&&this.press.id===e.pointerId&&(this.press=null,this.spin.release(e.timeStamp))};onWheel=e=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY)||this.press)return;e.preventDefault();let t=e.deltaX*(e.deltaMode===1?16:1);this.spin.holding||this.spin.grab(e.timeStamp),this.spin.drag(this.spin.position-t*this.unitsPerPixel(),e.timeStamp),this.idle=-6.5,window.clearTimeout(this.wheelTimer),this.wheelTimer=window.setTimeout(()=>this.spin.release(performance.now()),90)};arcOf(e){return e*this.spin.spacing+this.spin.position}update(e){this.spin.step(e);let t=this.hangers.length,n=(this.spin.position-this.lastPosition)/Math.max(e,.001);this.lastPosition=this.spin.position;let r=this.speed;this.speed+=(n-this.speed)*Math.min(1,e/.045),this.accel+=(_((this.speed-r)/Math.max(e,.001),-40,40)-this.accel)*Math.min(1,e/.03),this.spin.resting&&this.hovered===null&&!this.pointerInside&&(this.idle+=e,this.idle>V&&(this.idle=0,this.spin.push(-1)));let i=!this.spin.holding&&Math.abs(this.speed)<.6,a=this.pointerInside&&this.pointerType===`mouse`&&i?this.hit():null;a!==this.hovered&&(this.hovered=a,this.renderer.domElement.style.cursor=a===null?`grab`:`pointer`);let o=v(Math.round(-this.spin.position/this.spin.spacing),t);o!==this.front&&(this.front=o,this.callbacks.onFront(this.hangers[o].item,o));let{length:s}=this.rail,c=U*this.unitsPerPixel(),l=Math.sin(B),u=Math.cos(B);for(let t of this.hangers){let n=this.arcOf(t.index),r=this.rail.at(n),i=Math.abs(y(0,n,s))/this.spin.spacing,a=_(1-i,0,1),o=a*a*(3-2*a),d=_((i-1.6)/2.6,0,1)*.86;t.hover+=(+(this.hovered===t.index)-t.hover)*Math.min(1,e*8),t.along.step(e,this.accel*.35),t.across.step(e,this.speed*this.speed/r.radius*.3);let f=1-.7*t.hover;t.slot.position.set(r.x,L,r.z),t.slot.rotation.y=r.normal,t.swing.rotation.set(t.across.angle*f,0,t.along.angle*f),t.swing.position.set(0,t.hover*c,o*.12+t.hover*.1),t.swing.scale.setScalar(1+.05*o);let p=Math.cos(r.normal-B),m=t.material.uniforms;m.uTime.value=this.clock,m.uHover.value=t.hover,m.uCalm.value=f*(1+Math.min(1.2,Math.abs(this.speed)*.1)),m.uBend.value=_(-t.along.speed*.06-this.speed*.008,-.25,.25)*f,m.uFlare.value=_(-t.across.angle*.25,0,.12),m.uLight.value=(.8+.2*Math.max(0,p))*(.93+.07*o),m.uSheen.value=Math.sin(r.normal-B)*.7+.35,m.uFog.value=d,m.uBlur.value=_(i-.6,0,4)*.75,t.metal.opacity=1-d;let h=1.8975,g=Math.sin(t.along.angle)*h,v=-Math.sin(t.across.angle)*h+t.swing.position.z;t.shadow.position.set(r.x+Math.cos(r.normal)*g+Math.sin(r.normal)*v-l*.25,z,r.z-Math.sin(r.normal)*g+Math.cos(r.normal)*v-u*.25),t.shadow.rotation.y=r.normal,t.shadowMaterial.uniforms.uOpacity.value=.075*(1-d)*(.75+.25*Math.max(0,p))}this.placeLabel()}placeLabel(){let e=this.label;if(!e)return;let t=this.hovered===null?null:this.hangers[this.hovered];if(e.dataset.show=String(!!t),!t)return;t.slot.updateMatrixWorld(!0),this.labelPoint.set(0,-.3-I*.84,.12),t.cloth.localToWorld(this.labelPoint).project(this.camera);let n=this.renderer.domElement,r=(this.labelPoint.x+1)/2*n.clientWidth,i=(1-this.labelPoint.y)/2*n.clientHeight;e.style.transform=`translate(${r.toFixed(1)}px, ${i.toFixed(1)}px) translate(-50%, -50%)`}dispose(){window.clearTimeout(this.wheelTimer);let e=this.renderer.domElement;e.removeEventListener(`pointerdown`,this.onDown),e.removeEventListener(`pointermove`,this.onMove),e.removeEventListener(`pointerup`,this.onUp),e.removeEventListener(`pointercancel`,this.onCancel),e.removeEventListener(`wheel`,this.onWheel),this.label&&(this.label.dataset.show=`false`),super.dispose()}};export{J as Rack};