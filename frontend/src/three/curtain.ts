import * as THREE from 'three';
import { pixelRatio } from './support';

// Fitting-room curtain: a velvet sheet on a rail that is drawn shut across the screen and pulled open again.
// Drawn as one full-screen quad; the folds, their shading and the swaying hem all come from the fragment shader.
const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragment = /* glsl */ `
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
`;

export class Curtain {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private uniforms: Record<string, THREE.IUniform>;
  private frame = 0;
  private start = performance.now();
  cover = 0;

  constructor(canvas: HTMLCanvasElement, velvet: string, sheen: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(pixelRatio());
    // The shader writes straight to the sRGB canvas, so colours go in as sRGB values (THREE.Color would linearise them).
    const srgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
    this.uniforms = {
      uCover: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 },
      uVelvet: { value: srgb(velvet) }, uSheen: { value: srgb(sheen) },
    };
    const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, transparent: true });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private resize = () => {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.uniforms.uAspect.value = window.innerWidth / Math.max(1, window.innerHeight);
    this.draw();
  };

  private draw() {
    this.uniforms.uCover.value = this.cover;
    this.uniforms.uTime.value = (performance.now() - this.start) / 1000;
    this.renderer.render(this.scene, this.camera);
  }

  /** Animate to a cover value; resolves when the curtain has arrived. */
  to(target: number, duration: number) {
    cancelAnimationFrame(this.frame);
    const from = this.cover;
    const began = performance.now();
    return new Promise<void>(resolve => {
      const step = (now: number) => {
        const t = Math.min(1, (now - began) / duration);
        // Heavy fabric: slow start, quick middle, soft landing.
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.cover = from + (target - from) * eased;
        this.draw();
        if (t < 1) this.frame = requestAnimationFrame(step);
        else resolve();
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    this.renderer.dispose();
  }
}
