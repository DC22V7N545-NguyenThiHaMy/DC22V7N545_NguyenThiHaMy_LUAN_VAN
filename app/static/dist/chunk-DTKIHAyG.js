import{t as e}from"./app.js";import{_ as t,a as n,b as r,c as i,d as a,f as o,g as s,h as c,i as l,l as u,m as d,n as f,o as p,p as m,s as h,t as g,u as _,v,y}from"./chunk-BLpzp9Ms.js";var b=1.65,x=2.2,S=2.08,C=1.6,w=`
  uniform float uTime;
  uniform float uPhase;
  uniform float uHover;
  uniform float uWind;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vUv = uv;
    vec3 p = position;
    float hang = 1.0 - uv.y;                 // 0 at the hanger, 1 at the hem
    float calm = 1.0 - 0.75 * uHover;        // a lifted garment stops swaying
    float ripple = sin(p.x * 3.2 + uTime * 1.7 + uPhase) * 0.055 * hang * hang
                 + sin(p.y * 4.4 - uTime * 2.3 + uPhase * 1.7) * 0.03 * hang;
    float swing = (sin(uTime * 0.85 + uPhase) * 0.06 + uWind) * hang;
    p.z += ripple * calm + abs(swing) * 0.25;
    p.x += swing * 0.55 * calm;
    vShade = ripple * calm * 4.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,T=`
  precision highp float;
  uniform sampler2D uMap;
  uniform float uImageAspect;
  uniform float uOpacity;
  uniform float uHover;
  varying vec2 vUv;
  varying float vShade;
  float roundedBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    // Cover-fit the photo into the 3:4 panel.
    float panelAspect = ${(b/x).toFixed(4)};
    vec2 uv = vUv - 0.5;
    if (uImageAspect > panelAspect) uv.x *= panelAspect / uImageAspect; else uv.y *= uImageAspect / panelAspect;
    vec4 tex = texture2D(uMap, uv + 0.5);
    vec2 p = (vUv - 0.5) * vec2(${b.toFixed(2)}, ${x.toFixed(2)});
    float d = roundedBox(p, vec2(${(b/2).toFixed(2)}, ${(x/2).toFixed(2)}), 0.07);
    float alpha = (1.0 - smoothstep(-0.004, 0.004, d)) * uOpacity;
    if (alpha < 0.01) discard;
    vec3 color = tex.rgb * (0.94 + vShade) + 0.04 * uHover;
    gl_FragColor = vec4(color, alpha);
  }
`,E=class{host;callbacks;renderer;scene=new c;camera=new a(30,1,.1,60);hangers=[];raycaster=new m;pointer=new y(-9,-9);hovered=null;offset=0;velocity=0;dragging=null;visible=!0;frame=0;last=performance.now();clock=0;observers=[];textures=[];span;constructor(i,a,c,m){this.host=i,this.callbacks=c,this.renderer=new g({alpha:!0,antialias:!0,powerPreference:`low-power`}),this.renderer.setPixelRatio(e()),this.renderer.outputColorSpace=d,i.appendChild(this.renderer.domElement),this.camera.position.set(0,.3,8.4),this.camera.lookAt(0,.15,0),this.span=a.length*S,this.scene.add(new f(16777215,1.6));let y=new p(16777215,1.4);y.position.set(-3,5,6),this.scene.add(y);let E=new _({color:m,metalness:.55,roughness:.35}),D=Array.from({length:24},(e,t)=>{let n=-9+18*t/23;return new r(n,C,this.railZ(n))});this.scene.add(new u(new v(new l(D),160,.028,10,!1),E));let O=new t,k=new l([new r(0,0,0),new r(0,.1,0),new r(.05,.19,.03),new r(0,.24,.05),new r(-.05,.19,.03)]),A=new v(k,20,.012,6,!1),j=new n(.012,.012,b*.86,8),M=new o(b,x,14,18);M.translate(0,-2.2/2-.05,0),a.forEach((e,t)=>{let n=O.load(e.texture,e=>{let t=e.image;r.uniforms.uImageAspect.value=t.width/Math.max(1,t.height)});n.colorSpace=d,n.anisotropy=4,this.textures.push(n);let r=new s({vertexShader:w,fragmentShader:T,transparent:!0,side:2,uniforms:{uMap:{value:n},uTime:{value:0},uPhase:{value:t*1.37},uHover:{value:0},uWind:{value:0},uImageAspect:{value:.75},uOpacity:{value:1}}}),i=new h,a=new u(A,E),o=new u(j,E);o.rotation.z=Math.PI/2,o.position.y=-.04;let c=new u(M,r);c.userData.index=t,i.add(a,o,c),this.scene.add(i),this.hangers.push({group:i,garment:c,material:r,item:e,index:t,hover:0})});let N=this.renderer.domElement;N.addEventListener(`pointermove`,this.onMove),N.addEventListener(`pointerdown`,this.onDown),window.addEventListener(`pointerup`,this.onUp),N.addEventListener(`pointerleave`,this.onLeave);let P=new ResizeObserver(()=>this.resize());P.observe(i);let F=new IntersectionObserver(e=>{this.visible=e.some(e=>e.isIntersecting),this.visible&&this.loop()},{threshold:.05});F.observe(i),this.observers.push(P,F),document.addEventListener(`visibilitychange`,this.onVisibility),this.resize(),this.loop()}railZ(e){return-.09*e*e}resize(){let{clientWidth:e,clientHeight:t}=this.host;e&&t&&(this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.camera.position.z=e/t<.9?9.8:e/t<1.3?8.8:8.4,this.camera.updateProjectionMatrix())}nudge(e){this.velocity+=e*.055}onVisibility=()=>{document.hidden||(this.last=performance.now(),this.loop())};onMove=e=>{let t=this.renderer.domElement.getBoundingClientRect();if(this.pointer.set((e.clientX-t.left)/t.width*2-1,-((e.clientY-t.top)/t.height)*2+1),this.dragging){let n=(e.clientX-this.dragging.x)/t.width;this.dragging.moved=Math.max(this.dragging.moved,Math.abs(e.clientX-this.dragging.x));let r=this.dragging.offset+n*9,i=performance.now();this.velocity=(r-this.offset)/Math.max(16,i-this.dragging.time)*16,this.dragging.time=i,this.offset=r}};onDown=e=>{this.dragging={x:e.clientX,offset:this.offset,moved:0,time:performance.now(),pressed:this.hovered},this.renderer.domElement.setPointerCapture?.(e.pointerId)};onUp=()=>{let e=this.dragging;this.dragging=null,e&&e.moved<6&&e.pressed!==null&&this.callbacks.onOpen(this.hangers[e.pressed].item)};onLeave=()=>{this.dragging||this.pointer.set(-9,-9)};loop=()=>{if(cancelAnimationFrame(this.frame),!this.visible||document.hidden)return;let e=performance.now(),t=Math.min(.05,(e-this.last)/1e3);this.last=e,this.clock+=t,this.dragging||(this.offset+=this.velocity,this.velocity*=.93,this.hovered===null&&Math.abs(this.velocity)<.002&&(this.offset-=t*.18));let n=i.clamp(-this.velocity*2.2,-.35,.35);this.raycaster.setFromCamera(this.pointer,this.camera);let r=this.raycaster.intersectObjects(this.hangers.map(e=>e.garment))[0],a=r&&!this.dragging?r.object.userData.index:null;a!==this.hovered&&(this.hovered=a,this.renderer.domElement.style.cursor=a===null?`grab`:`pointer`,this.callbacks.onHover(a===null?null:this.hangers[a].item));for(let e of this.hangers){let r=((e.index*S+this.offset)%this.span+this.span)%this.span-this.span/2;e.hover+=(+(this.hovered===e.index)-e.hover)*Math.min(1,t*9),e.group.position.set(r,1.385,this.railZ(r)+e.hover*.45),e.group.rotation.y=-r*.045,e.group.rotation.x=-e.hover*.08;let a=Math.abs(r)/(this.span/2);e.material.uniforms.uOpacity.value=i.clamp((1-a)*3.2,0,1),e.material.uniforms.uTime.value=this.clock,e.material.uniforms.uHover.value=e.hover,e.material.uniforms.uWind.value+=(n-e.material.uniforms.uWind.value)*Math.min(1,t*4)}this.renderer.render(this.scene,this.camera),this.frame=requestAnimationFrame(this.loop)};dispose(){cancelAnimationFrame(this.frame),this.observers.forEach(e=>e.disconnect()),document.removeEventListener(`visibilitychange`,this.onVisibility),window.removeEventListener(`pointerup`,this.onUp),this.scene.traverse(e=>{let t=e;t.geometry?.dispose(),t.material?.dispose?.()}),this.textures.forEach(e=>e.dispose()),this.renderer.dispose(),this.renderer.domElement.remove()}};export{E as Rack};