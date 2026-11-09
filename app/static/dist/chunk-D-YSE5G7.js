import{a as e}from"./app.js";import{a as t,i as n,l as r,o as i,p as a,t as o,u as s}from"./chunk-Caaz8j3q.js";var c=`
  uniform float uTime;
  uniform float uSpeed;
  uniform float uAmp;
  uniform float uTwist;
  uniform float uSeed;
  varying vec2 vUv;
  varying float vSheen;
  void main() {
    vUv = uv;
    float x = position.x;
    float t = uTime * uSpeed + uSeed;
    vec3 centre = vec3(x, sin(x * 0.42 + t * 0.55) * uAmp + sin(x * 1.05 - t * 0.8) * 0.22, cos(x * 0.55 + t * 0.45) * 1.1);
    float angle = x * uTwist + t * 0.35;
    vec3 across = vec3(0.0, cos(angle), sin(angle));
    vec3 p = centre + across * position.y;
    // The face normal turns with the twist; its alignment with a light from upper-left gives the satin sheen.
    vec3 normal = normalize(vec3(-0.15, -sin(angle), cos(angle)));
    vSheen = pow(abs(dot(normal, normalize(vec3(-0.35, 0.6, 0.7)))), 6.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,l=`
  precision highp float;
  uniform vec3 uShadow;
  uniform vec3 uBase;
  uniform vec3 uLight;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vSheen;
  void main() {
    vec3 color = mix(uShadow, uBase, smoothstep(0.0, 0.55, vSheen));
    color = mix(color, uLight, smoothstep(0.55, 1.0, vSheen) * 0.85);
    // Soft ends along the length and a slightly worn edge across the width.
    float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float edge = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
    gl_FragColor = vec4(color, uOpacity * ends * edge);
  }
`,u=e=>new a(...[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)/255)),d=class{host;renderer;scene=new r;camera=new t(35,1,.1,60);materials=[];frame=0;visible=!0;start=performance.now();observers=[];constructor(t,r){this.host=t,this.renderer=new o({alpha:!0,antialias:!0,powerPreference:`low-power`}),this.renderer.setPixelRatio(e()),t.appendChild(this.renderer.domElement),this.camera.position.set(0,0,9);let a=[{width:1.25,amp:.9,twist:.32,speed:.55,seed:0,y:.35,opacity:.95,palette:r[0]},{width:.42,amp:.65,twist:.5,speed:.7,seed:2.4,y:-.25,opacity:.9,palette:r[1]}];for(let e of a){let t=new s({vertexShader:c,fragmentShader:l,transparent:!0,side:2,depthWrite:!1,uniforms:{uTime:{value:0},uSpeed:{value:e.speed},uAmp:{value:e.amp},uTwist:{value:e.twist},uSeed:{value:e.seed},uShadow:{value:u(e.palette.shadow)},uBase:{value:u(e.palette.base)},uLight:{value:u(e.palette.light)},uOpacity:{value:e.opacity}}}),r=new n(new i(18,e.width,360,8),t);r.position.y=e.y,r.rotation.z=-.1,this.scene.add(r),this.materials.push(t)}let d=new ResizeObserver(()=>this.resize());d.observe(t);let f=new IntersectionObserver(e=>{this.visible=e.some(e=>e.isIntersecting),this.visible&&this.loop()});f.observe(t),this.observers.push(d,f),document.addEventListener(`visibilitychange`,this.loop),this.resize(),this.loop()}resize(){let{clientWidth:e,clientHeight:t}=this.host;e&&t&&(this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.camera.position.z=Math.max(6.5,13.5/Math.max(this.camera.aspect,.6)),this.camera.updateProjectionMatrix())}loop=()=>{if(cancelAnimationFrame(this.frame),!this.visible||document.hidden)return;let e=(performance.now()-this.start)/1e3;for(let t of this.materials)t.uniforms.uTime.value=e;this.renderer.render(this.scene,this.camera),this.frame=requestAnimationFrame(this.loop)};dispose(){cancelAnimationFrame(this.frame),this.observers.forEach(e=>e.disconnect()),document.removeEventListener(`visibilitychange`,this.loop),this.scene.traverse(e=>{let t=e;t.geometry?.dispose(),t.material?.dispose?.()}),this.renderer.dispose(),this.renderer.domElement.remove()}};export{d as Ribbons};