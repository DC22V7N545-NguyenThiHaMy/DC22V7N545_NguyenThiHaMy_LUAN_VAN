import * as THREE from 'three';
import { pixelRatio } from './support';

// Two satin ribbons drifting across the top of a page, twisting so their sheen catches the light.
// The ribbon is a long thin plane; the vertex shader bends its centre line and turns it around its own length.
const vertex = /* glsl */ `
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
`;

const fragment = /* glsl */ `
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
`;

export interface RibbonPalette { shadow: string; base: string; light: string }

const srgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));

export class Ribbons {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  private materials: THREE.ShaderMaterial[] = [];
  private frame = 0;
  private visible = true;
  private start = performance.now();
  private observers: (IntersectionObserver | ResizeObserver)[] = [];

  constructor(private host: HTMLElement, palettes: [RibbonPalette, RibbonPalette]) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(pixelRatio());
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 0, 9);
    const specs = [
      { width: 1.25, amp: 0.9, twist: 0.32, speed: 0.55, seed: 0, y: 0.35, opacity: 0.95, palette: palettes[0] },
      { width: 0.42, amp: 0.65, twist: 0.5, speed: 0.7, seed: 2.4, y: -0.25, opacity: 0.9, palette: palettes[1] },
    ];
    for (const s of specs) {
      const material = new THREE.ShaderMaterial({
        vertexShader: vertex, fragmentShader: fragment, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uTime: { value: 0 }, uSpeed: { value: s.speed }, uAmp: { value: s.amp }, uTwist: { value: s.twist }, uSeed: { value: s.seed },
                    uShadow: { value: srgb(s.palette.shadow) }, uBase: { value: srgb(s.palette.base) }, uLight: { value: srgb(s.palette.light) },
                    uOpacity: { value: s.opacity } },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(18, s.width, 360, 8), material);
      mesh.position.y = s.y;
      mesh.rotation.z = -0.1;
      this.scene.add(mesh);
      this.materials.push(material);
    }
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    const seen = new IntersectionObserver(entries => { this.visible = entries.some(e => e.isIntersecting); if (this.visible) this.loop(); });
    seen.observe(host);
    this.observers.push(resize, seen);
    document.addEventListener('visibilitychange', this.loop);
    this.resize();
    this.loop();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the ribbons spanning the width whatever the shape of the band.
    this.camera.position.z = Math.max(6.5, 13.5 / Math.max(this.camera.aspect, 0.6));
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    cancelAnimationFrame(this.frame);
    if (!this.visible || document.hidden) return;
    const time = (performance.now() - this.start) / 1000;
    for (const m of this.materials) m.uniforms.uTime.value = time;
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.loop);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observers.forEach(o => o.disconnect());
    document.removeEventListener('visibilitychange', this.loop);
    this.scene.traverse(o => { const mesh = o as THREE.Mesh; mesh.geometry?.dispose(); (mesh.material as THREE.Material | undefined)?.dispose?.(); });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
