import * as THREE from 'three';
import { pixelRatio } from './support';

/**
 * Shared plumbing for the small product scenes: renderer in a host element, resize, a frame loop that stops while the host
 * is off screen or the tab is hidden, pointer position in normalised device coordinates, and full disposal.
 */
export abstract class Stage {
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera: THREE.PerspectiveCamera;
  protected pointer = new THREE.Vector2(0, 0);
  protected pointerInside = false;
  protected clock = 0;
  private frame = 0;
  private last = performance.now();
  private visible = true;
  private observers: (IntersectionObserver | ResizeObserver)[] = [];

  constructor(protected host: HTMLElement, fov = 30) {
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 60);
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.trackPointer);
    canvas.addEventListener('pointerenter', () => { this.pointerInside = true; });
    canvas.addEventListener('pointerleave', () => { this.pointerInside = false; });
  }

  /** Call at the end of the subclass constructor, once the scene exists. */
  protected startLoop() {
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(this.host);
    const seen = new IntersectionObserver(entries => { this.visible = entries.some(e => e.isIntersecting); if (this.visible) this.loop(); }, { threshold: 0.05 });
    seen.observe(this.host);
    this.observers.push(resize, seen);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
    this.loop();
  }

  private trackPointer = (event: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  };

  protected resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.onResize(w, h);
  }

  protected onResize(_w: number, _h: number) {}

  /** One animation step; dt in seconds (capped). */
  protected abstract update(dt: number): void;

  private onVisibility = () => { if (!document.hidden) { this.last = performance.now(); this.loop(); } };

  private loop = () => {
    cancelAnimationFrame(this.frame);
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.loop);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observers.forEach(o => o.disconnect());
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as (THREE.Material & { uniforms?: Record<string, THREE.IUniform> }) | undefined;
      Object.values(material?.uniforms || {}).forEach(u => (u.value as THREE.Texture | undefined)?.isTexture && (u.value as THREE.Texture).dispose());
      material?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** Cloth-like photo panel: hangs from its top edge, ripples a little, rounded corners, cover-fit image, satin sheen. */
export function clothMaterial(texture: THREE.Texture, width: number, height: number) {
  const material = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { uMap: { value: texture }, uTime: { value: 0 }, uPhase: { value: 0 }, uCalm: { value: 1 }, uImageAspect: { value: width / height },
                uOpacity: { value: 1 }, uSheen: { value: 0 }, uBend: { value: 0 } },
    vertexShader: /* glsl */ `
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
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap; uniform float uImageAspect; uniform float uOpacity; uniform float uSheen;
      varying vec2 vUv; varying float vShade;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        float panel = ${(width / height).toFixed(4)};
        vec2 uv = vUv - 0.5;
        if (uImageAspect > panel) uv.x *= panel / uImageAspect; else uv.y *= uImageAspect / panel;
        vec3 color = texture2D(uMap, uv + 0.5).rgb;
        vec2 p = (vUv - 0.5) * vec2(${width.toFixed(3)}, ${height.toFixed(3)});
        float d = box(p, vec2(${(width / 2).toFixed(3)}, ${(height / 2).toFixed(3)}), ${(Math.min(width, height) * 0.045).toFixed(3)});
        float alpha = (1.0 - smoothstep(-0.004, 0.004, d)) * uOpacity;
        if (alpha < 0.01) discard;
        // A soft band of light that slides across as the panel turns.
        float band = exp(-pow((vUv.x + vUv.y * 0.35 - 0.2 - uSheen) * 3.2, 2.0)) * 0.16;
        gl_FragColor = vec4(color * (0.95 + vShade) + band, alpha);
      }`,
  });
  return material;
}

export function loadTexture(url: string, onAspect: (aspect: number) => void) {
  const texture = new THREE.TextureLoader().load(url, loaded => {
    const image = loaded.image as HTMLImageElement;
    onAspect(image.width / Math.max(1, image.height));
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
