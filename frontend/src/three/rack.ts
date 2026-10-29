import * as THREE from 'three';
import { pixelRatio } from './support';

// A clothes rail seen at an angle: real catalog photos hang from hooks like garments, sway as fabric does, and slide along
// the rail when dragged. One draw loop, paused whenever the rail is off screen or the tab is hidden.
export interface RackItem { id: number; name: string; price: string; texture: string }
interface Callbacks { onHover: (item: RackItem | null) => void; onOpen: (item: RackItem) => void }

const PANEL_W = 1.65;
const PANEL_H = 2.2;
const SPACING = 2.08;
const RAIL_Y = 1.6;

const garmentVertex = /* glsl */ `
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
`;

const garmentFragment = /* glsl */ `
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
    float panelAspect = ${(PANEL_W / PANEL_H).toFixed(4)};
    vec2 uv = vUv - 0.5;
    if (uImageAspect > panelAspect) uv.x *= panelAspect / uImageAspect; else uv.y *= uImageAspect / panelAspect;
    vec4 tex = texture2D(uMap, uv + 0.5);
    vec2 p = (vUv - 0.5) * vec2(${PANEL_W.toFixed(2)}, ${PANEL_H.toFixed(2)});
    float d = roundedBox(p, vec2(${(PANEL_W / 2).toFixed(2)}, ${(PANEL_H / 2).toFixed(2)}), 0.07);
    float alpha = (1.0 - smoothstep(-0.004, 0.004, d)) * uOpacity;
    if (alpha < 0.01) discard;
    vec3 color = tex.rgb * (0.94 + vShade) + 0.04 * uHover;
    gl_FragColor = vec4(color, alpha);
  }
`;

export class Rack {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private hangers: { group: THREE.Group; garment: THREE.Mesh; material: THREE.ShaderMaterial; item: RackItem; index: number; hover: number }[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-9, -9);
  private hovered: number | null = null;
  private offset = 0;
  private velocity = 0;
  private dragging: { x: number; offset: number; moved: number; time: number; pressed: number | null } | null = null;
  private visible = true;
  private frame = 0;
  private last = performance.now();
  private clock = 0;
  private observers: (IntersectionObserver | ResizeObserver)[] = [];
  private textures: THREE.Texture[] = [];
  private span: number;

  constructor(private host: HTMLElement, items: RackItem[], private callbacks: Callbacks, railColor: string) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 0.3, 8.4);
    this.camera.lookAt(0, 0.15, 0);
    this.span = items.length * SPACING;

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-3, 5, 6);
    this.scene.add(key);

    // The rail: a brushed metal tube bowing away from the viewer at both ends.
    const metal = new THREE.MeshStandardMaterial({ color: railColor, metalness: 0.55, roughness: 0.35 });
    const railPoints = Array.from({ length: 24 }, (_, i) => { const x = -9 + (18 * i) / 23; return new THREE.Vector3(x, RAIL_Y, this.railZ(x)); });
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPoints), 160, 0.028, 10, false), metal));

    const loader = new THREE.TextureLoader();
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0), new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0.05, 0.19, 0.03), new THREE.Vector3(0, 0.24, 0.05),
      new THREE.Vector3(-0.05, 0.19, 0.03),
    ]);
    const hookGeometry = new THREE.TubeGeometry(hookCurve, 20, 0.012, 6, false);
    const barGeometry = new THREE.CylinderGeometry(0.012, 0.012, PANEL_W * 0.86, 8);
    const garmentGeometry = new THREE.PlaneGeometry(PANEL_W, PANEL_H, 14, 18);
    garmentGeometry.translate(0, -PANEL_H / 2 - 0.05, 0); // hang from the top edge

    items.forEach((item, index) => {
      const texture = loader.load(item.texture, loaded => {
        const image = loaded.image as HTMLImageElement;
        material.uniforms.uImageAspect.value = image.width / Math.max(1, image.height);
      });
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.textures.push(texture);
      const material = new THREE.ShaderMaterial({
        vertexShader: garmentVertex, fragmentShader: garmentFragment, transparent: true, side: THREE.DoubleSide,
        uniforms: { uMap: { value: texture }, uTime: { value: 0 }, uPhase: { value: index * 1.37 }, uHover: { value: 0 }, uWind: { value: 0 },
                    uImageAspect: { value: 0.75 }, uOpacity: { value: 1 } },
      });
      const group = new THREE.Group();
      const hook = new THREE.Mesh(hookGeometry, metal);
      const bar = new THREE.Mesh(barGeometry, metal);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = -0.04;
      const garment = new THREE.Mesh(garmentGeometry, material);
      garment.userData.index = index;
      group.add(hook, bar, garment);
      this.scene.add(group);
      this.hangers.push({ group, garment, material, item, index, hover: 0 });
    });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointerleave', this.onLeave);
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    const seen = new IntersectionObserver(entries => { this.visible = entries.some(e => e.isIntersecting); if (this.visible) this.loop(); }, { threshold: 0.05 });
    seen.observe(host);
    this.observers.push(resize, seen);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
    this.loop();
  }

  private railZ(x: number) {
    return -0.09 * x * x;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Frame the rail from the hooks to just below the hems; narrow screens pull back so two garments stay in view.
    this.camera.position.z = w / h < 0.9 ? 9.8 : w / h < 1.3 ? 8.8 : 8.4;
    this.camera.updateProjectionMatrix();
  }

  /** Move the rail by whole garments (keyboard and arrow buttons). */
  nudge(direction: number) {
    this.velocity += direction * 0.055;
  }

  private onVisibility = () => { if (!document.hidden) { this.last = performance.now(); this.loop(); } };

  private onMove = (event: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    if (this.dragging) {
      const dx = (event.clientX - this.dragging.x) / rect.width;
      this.dragging.moved = Math.max(this.dragging.moved, Math.abs(event.clientX - this.dragging.x));
      const target = this.dragging.offset + dx * 9;
      const now = performance.now();
      this.velocity = (target - this.offset) / Math.max(16, now - this.dragging.time) * 16;
      this.dragging.time = now;
      this.offset = target;
    }
  };

  private onDown = (event: PointerEvent) => {
    // Remember the garment under the pointer now: hover is suspended while the rail is being dragged.
    this.dragging = { x: event.clientX, offset: this.offset, moved: 0, time: performance.now(), pressed: this.hovered };
    this.renderer.domElement.setPointerCapture?.(event.pointerId);
  };

  private onUp = () => {
    const drag = this.dragging;
    this.dragging = null;
    // A press that did not travel is a click on the garment under the pointer.
    if (drag && drag.moved < 6 && drag.pressed !== null) this.callbacks.onOpen(this.hangers[drag.pressed].item);
  };

  private onLeave = () => { if (!this.dragging) this.pointer.set(-9, -9); };

  private loop = () => {
    cancelAnimationFrame(this.frame);
    if (!this.visible || document.hidden) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.clock += dt;
    if (!this.dragging) {
      this.offset += this.velocity;
      this.velocity *= 0.93;
      if (this.hovered === null && Math.abs(this.velocity) < 0.002) this.offset -= dt * 0.18; // a slow drift when idle
    }
    const wind = THREE.MathUtils.clamp(-this.velocity * 2.2, -0.35, 0.35);

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.hangers.map(h => h.garment))[0];
    const hovered = hit && !this.dragging ? (hit.object.userData.index as number) : null;
    if (hovered !== this.hovered) {
      this.hovered = hovered;
      this.renderer.domElement.style.cursor = hovered === null ? 'grab' : 'pointer';
      this.callbacks.onHover(hovered === null ? null : this.hangers[hovered].item);
    }

    for (const h of this.hangers) {
      const x = ((h.index * SPACING + this.offset) % this.span + this.span) % this.span - this.span / 2;
      h.hover += ((this.hovered === h.index ? 1 : 0) - h.hover) * Math.min(1, dt * 9);
      // The hook's crown (0.24 above the group origin) rests on the rail; a hovered garment swings towards the viewer.
      h.group.position.set(x, RAIL_Y - 0.215, this.railZ(x) + h.hover * 0.45);
      h.group.rotation.y = -x * 0.045;                      // garments turn with the bend of the rail
      h.group.rotation.x = -h.hover * 0.08;
      const edge = Math.abs(x) / (this.span / 2);
      h.material.uniforms.uOpacity.value = THREE.MathUtils.clamp((1 - edge) * 3.2, 0, 1); // fade where the loop wraps
      h.material.uniforms.uTime.value = this.clock;
      h.material.uniforms.uHover.value = h.hover;
      h.material.uniforms.uWind.value += (wind - h.material.uniforms.uWind.value) * Math.min(1, dt * 4);
    }
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.loop);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observers.forEach(o => o.disconnect());
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pointerup', this.onUp);
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | undefined;
      material?.dispose?.();
    });
    this.textures.forEach(t => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
