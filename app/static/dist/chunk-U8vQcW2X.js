import{a as e}from"./app.js";import{_ as t,g as n,p as r,r as i,t as a,u as o,x as s}from"./chunk-h3c-r4Xo.js";var c=`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`,l=`
  precision highp float;
  varying vec2 vUv;
  uniform float uCover;     // 0 = curtain gathered at the left edge, 1 = drawn fully across
  uniform float uTime;
  uniform float uAspect;
  uniform vec3 uVelvet;
  uniform vec3 uSheen;

  void main() {
    float reach = uCover * 1.08;                       // a little overshoot so the right edge is truly covered
    // Leading edge sways like fabric in motion; it settles when the curtain stops.
    float settle = sin(uCover * 3.14159);
    float edge = reach + 0.018 * sin(vUv.y * 9.0 + uTime * 3.0) * settle + 0.012 * sin(vUv.y * 23.0 - uTime * 2.0) * settle;
    if (vUv.x > edge) discard;

    // Folds bunch up while the curtain is gathered and spread out when it is drawn (about 19 across the screen when shut).
    float local = vUv.x / max(reach, 0.0001);
    float folds = 19.0 + 16.0 * (1.0 - uCover);
    float phase = local * folds * 6.28318 + 0.22 * sin(vUv.y * 4.0 + uTime * 1.4);
    float fold = 0.5 + 0.5 * cos(phase);

    vec3 color = mix(uVelvet * 0.66, uVelvet * 1.32, smoothstep(0.05, 0.95, fold));
    color += uSheen * pow(fold, 14.0) * 0.12;              // narrow highlight on each fold crest
    color *= 0.82 + 0.18 * smoothstep(0.0, 0.35, vUv.y);  // floor shadow at the hem
    color *= 1.0 - 0.3 * smoothstep(edge - 0.035, edge, vUv.x); // the leading edge turns away from the light
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));  // one 8-bit step of noise keeps the folds from banding
    gl_FragColor = vec4(color + (noise - 0.5) / 255.0, 1.0);
  }
`,u=class{renderer;scene=new n;camera=new i;uniforms;frame=0;start=performance.now();cover=0;constructor(n,i,u){this.renderer=new a({canvas:n,alpha:!0,antialias:!1,powerPreference:`low-power`}),this.renderer.setPixelRatio(e());let d=e=>new s(...[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)/255));this.uniforms={uCover:{value:0},uTime:{value:0},uAspect:{value:1},uVelvet:{value:d(i)},uSheen:{value:d(u)}};let f=new t({vertexShader:c,fragmentShader:l,uniforms:this.uniforms,transparent:!0});this.scene.add(new o(new r(2,2),f)),this.resize(),window.addEventListener(`resize`,this.resize)}resize=()=>{this.renderer.setSize(window.innerWidth,window.innerHeight,!1),this.uniforms.uAspect.value=window.innerWidth/Math.max(1,window.innerHeight),this.draw()};draw(){this.uniforms.uCover.value=this.cover,this.uniforms.uTime.value=(performance.now()-this.start)/1e3,this.renderer.render(this.scene,this.camera)}to(e,t){cancelAnimationFrame(this.frame);let n=this.cover,r=performance.now();return new Promise(i=>{let a=o=>{let s=Math.min(1,(o-r)/t),c=s<.5?4*s*s*s:1-(-2*s+2)**3/2;this.cover=n+(e-n)*c,this.draw(),s<1?this.frame=requestAnimationFrame(a):i()};this.frame=requestAnimationFrame(a)})}dispose(){cancelAnimationFrame(this.frame),window.removeEventListener(`resize`,this.resize),this.renderer.dispose()}};export{u as Curtain};