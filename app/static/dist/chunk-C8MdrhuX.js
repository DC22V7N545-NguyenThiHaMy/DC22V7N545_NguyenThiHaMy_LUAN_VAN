import{t as e}from"./app.js";import{_ as t,d as n,g as r,h as i,m as a,t as o,y as s}from"./chunk-BLpzp9Ms.js";var c=class{host;renderer;scene=new i;camera;pointer=new s(0,0);pointerInside=!1;clock=0;frame=0;last=performance.now();visible=!0;observers=[];constructor(t,r=30){this.host=t,this.camera=new n(r,1,.1,60),this.renderer=new o({alpha:!0,antialias:!0,powerPreference:`low-power`}),this.renderer.setPixelRatio(e()),this.renderer.outputColorSpace=a,t.appendChild(this.renderer.domElement);let i=this.renderer.domElement;i.addEventListener(`pointermove`,this.trackPointer),i.addEventListener(`pointerenter`,()=>{this.pointerInside=!0}),i.addEventListener(`pointerleave`,()=>{this.pointerInside=!1})}startLoop(){let e=new ResizeObserver(()=>this.resize());e.observe(this.host);let t=new IntersectionObserver(e=>{this.visible=e.some(e=>e.isIntersecting),this.visible&&this.loop()},{threshold:.05});t.observe(this.host),this.observers.push(e,t),document.addEventListener(`visibilitychange`,this.onVisibility),this.resize(),this.loop()}trackPointer=e=>{let t=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-t.left)/t.width*2-1,-((e.clientY-t.top)/t.height)*2+1)};resize(){let{clientWidth:e,clientHeight:t}=this.host;e&&t&&(this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.camera.updateProjectionMatrix(),this.onResize(e,t))}onResize(e,t){}onVisibility=()=>{document.hidden||(this.last=performance.now(),this.loop())};loop=()=>{if(cancelAnimationFrame(this.frame),!this.visible||document.hidden)return;let e=performance.now(),t=Math.min(.05,(e-this.last)/1e3);this.last=e,this.clock+=t,this.update(t),this.renderer.render(this.scene,this.camera),this.frame=requestAnimationFrame(this.loop)};dispose(){cancelAnimationFrame(this.frame),this.observers.forEach(e=>e.disconnect()),document.removeEventListener(`visibilitychange`,this.onVisibility),this.scene.traverse(e=>{let t=e;t.geometry?.dispose();let n=t.material;Object.values(n?.uniforms||{}).forEach(e=>e.value?.isTexture&&e.value.dispose()),n?.dispose?.()}),this.renderer.dispose(),this.renderer.domElement.remove()}};function l(e,t,n){return new r({transparent:!0,side:2,uniforms:{uMap:{value:e},uTime:{value:0},uPhase:{value:0},uCalm:{value:1},uImageAspect:{value:t/n},uOpacity:{value:1},uSheen:{value:0},uBend:{value:0}},vertexShader:`
      uniform float uTime; uniform float uPhase; uniform float uCalm; uniform float uBend;
      varying vec2 vUv; varying float vShade;
      void main() {
        vUv = uv;
        vec3 p = position;
        float hang = 1.0 - uv.y;
        float ripple = (sin(p.x * 2.6 + uTime * 1.5 + uPhase) * 0.05 * hang * hang + sin(p.y * 3.4 - uTime * 2.0 + uPhase) * 0.025 * hang) * uCalm;
        // Bend the whole panel into a shallow curve, as fabric draped over a form.
        p.z += ripple - uBend * p.x * p.x;
        vShade = ripple * 4.0 - uBend * p.x * 0.6;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,fragmentShader:`
      precision highp float;
      uniform sampler2D uMap; uniform float uImageAspect; uniform float uOpacity; uniform float uSheen;
      varying vec2 vUv; varying float vShade;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        float panel = ${(t/n).toFixed(4)};
        vec2 uv = vUv - 0.5;
        if (uImageAspect > panel) uv.x *= panel / uImageAspect; else uv.y *= uImageAspect / panel;
        vec3 color = texture2D(uMap, uv + 0.5).rgb;
        vec2 p = (vUv - 0.5) * vec2(${t.toFixed(3)}, ${n.toFixed(3)});
        float d = box(p, vec2(${(t/2).toFixed(3)}, ${(n/2).toFixed(3)}), ${(Math.min(t,n)*.045).toFixed(3)});
        float alpha = (1.0 - smoothstep(-0.004, 0.004, d)) * uOpacity;
        if (alpha < 0.01) discard;
        // A soft band of light that slides across as the panel turns.
        float band = exp(-pow((vUv.x + vUv.y * 0.35 - 0.2 - uSheen) * 3.2, 2.0)) * 0.16;
        gl_FragColor = vec4(color * (0.95 + vShade) + band, alpha);
      }`})}function u(e,n){let r=new t().load(e,e=>{let t=e.image;n(t.width/Math.max(1,t.height))});return r.colorSpace=a,r.anisotropy=4,r}export{l as n,u as r,c as t};