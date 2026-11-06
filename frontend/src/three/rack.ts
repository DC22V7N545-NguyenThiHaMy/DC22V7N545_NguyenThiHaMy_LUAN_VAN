import * as THREE from 'three';
import { OvalRail, Spin, Swing, clamp, loopDelta, railFor, wrap } from './carouselMotion';
import { Stage, loadTexture } from './stage';

// A boutique carousel rail: the most-loved garments hang on hooks around a slim oval rail suspended from the ceiling.
// The eye goes to the front three to five; the rest turn away along the curve and fade into the room, softer and paler
// with every place they are from the front. The rail moves under the hand, coasts after a flick and stops on a garment;
// each garment sways on its hook as the rail speeds up, slows down and rounds the ends of the oval. A key light from the
// front left brightens a garment as it turns towards it. Motion maths lives in carouselMotion.ts.
export interface RackItem { id: number; name: string; price: string; texture: string }
interface Callbacks {
  onFront: (item: RackItem, index: number) => void;
  onOpen: (item: RackItem) => void;
}
export interface RackColors { rail: string; ground: string }
export interface RackOptions {
  /** Garment to start at the front (kept when the scene is rebuilt for a theme change). */
  start?: number;
  /** HTML label ("Khám phá thiết kế") the scene pins to the hovered garment. */
  label?: HTMLElement | null;
}

const PANEL_W = 1.6;
const PANEL_H = 2.13;
const RAIL_Y = 1.5;
const HOOK_DROP = 0.3;                                 // rail centre to the garment's top edge
const HEM_Y = RAIL_Y - HOOK_DROP - PANEL_H;
const FLOOR_Y = HEM_Y - 0.3;
const GAP = 0.2;                                       // space between neighbours along the rail
const KEY_YAW = -0.5;                                  // the key light comes from the front left
const IDLE_TURN = 6.5;                                 // seconds untouched before the display turns by itself
const TAP = 6;                                         // px a press may travel and still count as a tap
const HOVER_LIFT = 8;                                  // px a garment rises under the mouse

const srgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));

const clothVertex = /* glsl */ `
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
    float across = p.x / ${(PANEL_W / 2).toFixed(3)};
    float ripple = (sin(p.x * 3.0 + uTime * 1.2 + uPhase) * 0.035 * hang * hang
                  + sin(p.y * 4.2 - uTime * 1.6 + uPhase * 1.7) * 0.02 * hang) * uCalm;
    // A garment has a body: rounded across, not a board. The hem trails the swing and the rail's travel.
    p.z += 0.09 * (1.0 - across * across) + ripple + uFlare * hang * hang + abs(uBend) * hang * 0.25;
    p.x += uBend * hang * hang;
    vShade = ripple * 4.0 - across * 0.045;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const clothFragment = /* glsl */ `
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
    vec2 p = (vUv - 0.5) * vec2(${PANEL_W.toFixed(3)}, ${PANEL_H.toFixed(3)});
    float d = roundedBox(p, vec2(${(PANEL_W / 2).toFixed(3)}, ${(PANEL_H / 2).toFixed(3)}), 0.07);
    float alpha = 1.0 - smoothstep(-0.005, 0.005, d);
    if (alpha < 0.01) discard;
    vec3 mean = texture2D(uMap, vec2(0.5), 14.0).rgb;
    vec3 color;
    if (gl_FrontFacing) {
      // Every photo fills the same 3:4 panel. Tall photos are cropped towards the top, keeping head and shoulders.
      float panelAspect = ${(PANEL_W / PANEL_H).toFixed(4)};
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
`;

const shadowFragment = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  varying vec2 vUv;
  float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 q = (vUv - 0.5) * 2.0;
    float a = uOpacity * exp(-dot(q, q) * 3.2);
    gl_FragColor = vec4(0.1, 0.06, 0.03, clamp(a + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0));
  }
`;

interface Hanger {
  item: RackItem;
  index: number;
  slot: THREE.Group;         // sits on the rail, faces outwards
  swing: THREE.Group;        // hook, hanger bar and cloth, pivoting on the rail
  cloth: THREE.Mesh;
  material: THREE.ShaderMaterial;
  metal: THREE.MeshStandardMaterial;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.ShaderMaterial;
  along: Swing;              // swing along the rail
  across: Swing;             // swing out from the rail, as the oval's ends fling the hem outwards
  hover: number;
}

export class Rack extends Stage {
  private rail: OvalRail;
  private spin: Spin;
  private hangers: Hanger[] = [];
  private raycaster = new THREE.Raycaster();
  private hovered: number | null = null;
  private front = -1;
  private press: { id: number; x: number; start: number; moved: number; garment: number | null; caught: boolean; type: string } | null = null;
  private pointerType = 'mouse';
  private wheelTimer = 0;
  private idle = 0;
  // Rail speed (smoothed from frame to frame) and its rate of change: the forces that swing the garments.
  private lastPosition: number;
  private speed = 0;
  private accel = 0;
  private lookAt = new THREE.Vector3();
  private label: HTMLElement | null;
  private labelPoint = new THREE.Vector3();

  constructor(host: HTMLElement, items: RackItem[], private callbacks: Callbacks, colors: RackColors, options: RackOptions = {}) {
    super(host, 34);
    this.label = options.label ?? null;
    this.rail = railFor(Math.max(items.length * (PANEL_W + GAP), 19));
    const spacing = this.rail.length / items.length;
    this.spin = new Spin(spacing, -wrap(options.start ?? 0, items.length) * spacing);
    this.lastPosition = this.spin.position;

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(Math.sin(KEY_YAW) * 8, 7, Math.cos(KEY_YAW) * 8);
    this.scene.add(key);
    // The far side of the rail and its rods melt into the room (the cloth shader fades the garments itself).
    this.scene.fog = new THREE.Fog(colors.ground, 10, 16);

    // A slim oval rail and the two fine rods it hangs from.
    const metal = new THREE.MeshStandardMaterial({ color: colors.rail, metalness: 0.55, roughness: 0.32 });
    const loop = Array.from({ length: 96 }, (_, i) => { const p = this.rail.at((i / 96) * this.rail.length); return new THREE.Vector3(p.x, RAIL_Y, p.z); });
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 240, 0.018, 8, true), metal));
    for (const side of [-1, 1]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 10, 6), metal);
      rod.position.set(side * this.rail.rx, RAIL_Y + 5, 0);
      this.scene.add(rod);
    }

    // A fine wire hook that curls over the rail (front to back), the hanger bar, and the cloth below it.
    const hookGeometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -HOOK_DROP + 0.04, 0), new THREE.Vector3(0, -0.14, 0.01), new THREE.Vector3(0, -0.03, 0.045),
      new THREE.Vector3(0, 0.035, 0.033), new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 0.032, -0.033), new THREE.Vector3(0, -0.005, -0.038),
    ]), 24, 0.0075, 6, false);
    const barGeometry = new THREE.CylinderGeometry(0.008, 0.008, PANEL_W * 0.8, 6);
    barGeometry.rotateZ(Math.PI / 2);
    barGeometry.translate(0, -HOOK_DROP + 0.04, 0);
    const clothGeometry = new THREE.PlaneGeometry(PANEL_W, PANEL_H, 16, 20);
    clothGeometry.translate(0, -PANEL_H / 2 - HOOK_DROP, 0);
    const shadowGeometry = new THREE.PlaneGeometry(PANEL_W * 1.6, 1.0);
    shadowGeometry.rotateX(-Math.PI / 2);
    const fogColor = srgb(colors.ground);

    items.forEach((item, index) => {
      const material = new THREE.ShaderMaterial({
        vertexShader: clothVertex, fragmentShader: clothFragment, transparent: true, side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: loadTexture(item.texture, aspect => { material.uniforms.uImageAspect.value = aspect; }) },
          uTime: { value: 0 }, uPhase: { value: index * 1.37 }, uCalm: { value: 1 }, uBend: { value: 0 }, uFlare: { value: 0 },
          uImageAspect: { value: 0.75 }, uHover: { value: 0 }, uLight: { value: 1 }, uSheen: { value: 0 }, uFog: { value: 0 },
          uBlur: { value: 0 }, uFogColor: { value: fogColor },
        },
      });
      const cloth = new THREE.Mesh(clothGeometry, material);
      cloth.userData.index = index;
      // Each hanger has its own metal so its hook can fade with its garment.
      const hangerMetal = metal.clone();
      hangerMetal.transparent = true;
      const swing = new THREE.Group();
      swing.add(new THREE.Mesh(hookGeometry, hangerMetal), new THREE.Mesh(barGeometry, hangerMetal), cloth);
      const slot = new THREE.Group();
      slot.add(swing);
      const shadowMaterial = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uOpacity: { value: 0 } }, fragmentShader: shadowFragment,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      });
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.renderOrder = -1;
      this.scene.add(slot, shadow);
      this.hangers.push({ item, index, slot, swing, cloth, material, metal: hangerMetal, shadow, shadowMaterial, along: new Swing(), across: new Swing(), hover: 0 });
    });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.startLoop();
  }

  protected onResize(w: number, h: number) {
    // Stand back far enough that the front garment fills a little under half the height (and half the width on narrow
    // frames), leaving the copy beside it room to lead. Wide frames step back a little more so most of the oval fits.
    // The eye sits just above the rail: the far side shows over the near one without the back row taking over.
    const aspect = w / h;
    const wide = aspect > 1.15;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const toFront = Math.max(PANEL_H / (2 * tan * (wide ? 0.46 : 0.45)), PANEL_W / (2 * tan * aspect * 0.5));
    const base = toFront + this.rail.rz;
    const wholeOval = (this.rail.rx + 0.6) / (tan * aspect);
    const toCentre = wide ? Math.max(base, Math.min(wholeOval, base * 1.12)) : base;
    this.camera.position.set(0, RAIL_Y + 0.62, toCentre);
    // Aim below the garments so they sit above the product details and arrows at the foot of the frame.
    this.lookAt.set(0, RAIL_Y - HOOK_DROP - PANEL_H * 0.5 - (wide ? 0.5 : 0.64), 0);
    this.camera.lookAt(this.lookAt);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = toCentre - this.rail.rz * 0.1;
    fog.far = toCentre + this.rail.rz * 1.5;
  }

  /** Scene units moved by one CSS pixel at the front garment, so the rail stays under the finger. */
  private unitsPerPixel() {
    const distance = this.camera.position.distanceTo(new THREE.Vector3(0, RAIL_Y - HOOK_DROP - PANEL_H / 2, this.rail.rz));
    const height = this.renderer.domElement.clientHeight || 1;
    return (2 * distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / height;
  }

  /** Turn the rail by whole garments (arrow buttons). */
  nudge(direction: number) {
    this.idle = -IDLE_TURN;
    this.spin.push(direction);
  }

  private garmentAt(event: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    return this.hit();
  }

  private hit() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.hangers.map(h => h.cloth))[0];
    return hit ? (hit.object.userData.index as number) : null;
  }

  private onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointerType = event.pointerType;
    const garment = this.garmentAt(event);
    // A hand on a turning rail stops it; that press is a catch, never a tap that opens something.
    const caught = this.spin.grab(event.timeStamp) > 1.5;
    this.press = { id: event.pointerId, x: event.clientX, start: this.spin.position, moved: 0, garment, caught, type: event.pointerType };
    this.renderer.domElement.setPointerCapture?.(event.pointerId);
    this.idle = -IDLE_TURN;
  };

  private onMove = (event: PointerEvent) => {
    this.pointerType = event.pointerType;
    const press = this.press;
    if (!press || press.id !== event.pointerId) return;
    press.moved = Math.max(press.moved, Math.abs(event.clientX - press.x));
    this.spin.drag(press.start + (event.clientX - press.x) * this.unitsPerPixel(), event.timeStamp);
  };

  private onUp = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.id !== event.pointerId) return;
    this.press = null;
    this.spin.release(event.timeStamp);
    if (press.moved >= TAP || press.caught || press.garment === null) return;
    const hanger = this.hangers[press.garment];
    // The mouse opens the garment it hovers ("Khám phá thiết kế" is showing on it). A finger opens the front garment
    // and brings any other round to the front first.
    if (press.type === 'mouse' || press.garment === this.front) this.callbacks.onOpen(hanger.item);
    else this.spin.pushTo(this.spin.position - loopDelta(0, this.arcOf(press.garment), this.rail.length));
  };

  private onCancel = (event: PointerEvent) => {
    if (!this.press || this.press.id !== event.pointerId) return;
    this.press = null;
    this.spin.release(event.timeStamp);
  };

  /** Sideways trackpad swipes turn the rail; vertical wheel scrolling is left to the page. */
  private onWheel = (event: WheelEvent) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || this.press) return;
    event.preventDefault();
    const dx = event.deltaX * (event.deltaMode === 1 ? 16 : 1);
    if (!this.spin.holding) this.spin.grab(event.timeStamp);
    this.spin.drag(this.spin.position - dx * this.unitsPerPixel(), event.timeStamp);
    this.idle = -IDLE_TURN;
    window.clearTimeout(this.wheelTimer);
    this.wheelTimer = window.setTimeout(() => this.spin.release(performance.now()), 90);
  };

  /** Where garment `index` sits along the rail now (0 = front centre). */
  private arcOf(index: number) {
    return index * this.spin.spacing + this.spin.position;
  }

  protected update(dt: number) {
    this.spin.step(dt);
    const count = this.hangers.length;

    // Forces on the hooks: speed along the rail (smoothed, as a pointer reports in jumps) and its change.
    const raw = (this.spin.position - this.lastPosition) / Math.max(dt, 1e-3);
    this.lastPosition = this.spin.position;
    const previous = this.speed;
    this.speed += (raw - this.speed) * Math.min(1, dt / 0.045);
    this.accel += (clamp((this.speed - previous) / Math.max(dt, 1e-3), -40, 40) - this.accel) * Math.min(1, dt / 0.03);

    // Idle: the display turns by one garment now and then, unless someone is pointing at it.
    if (this.spin.resting && this.hovered === null && !this.pointerInside) {
      this.idle += dt;
      if (this.idle > IDLE_TURN) { this.idle = 0; this.spin.push(-1); }
    }

    // Hover (lift + label) only while the rail is all but still, so the label never chases garments sliding past.
    const settled = !this.spin.holding && Math.abs(this.speed) < 0.6;
    const hovered = this.pointerInside && this.pointerType === 'mouse' && settled ? this.hit() : null;
    if (hovered !== this.hovered) {
      this.hovered = hovered;
      this.renderer.domElement.style.cursor = hovered === null ? 'grab' : 'pointer';
    }
    const front = wrap(Math.round(-this.spin.position / this.spin.spacing), count);
    if (front !== this.front) {
      this.front = front;
      this.callbacks.onFront(this.hangers[front].item, front);
    }

    const { length } = this.rail;
    const lift = HOVER_LIFT * this.unitsPerPixel();
    const lightX = Math.sin(KEY_YAW);
    const lightZ = Math.cos(KEY_YAW);
    for (const h of this.hangers) {
      const s = this.arcOf(h.index);
      const point = this.rail.at(s);
      const places = Math.abs(loopDelta(0, s, length)) / this.spin.spacing;      // garments away from the front
      const present = clamp(1 - places, 0, 1);
      const presentEase = present * present * (3 - 2 * present);
      // Focus on the front few: from the third place on, garments fade into the room and soften.
      const fade = clamp((places - 1.6) / 2.6, 0, 1) * 0.86;
      h.hover += ((this.hovered === h.index ? 1 : 0) - h.hover) * Math.min(1, dt * 8);

      // Swing: along the rail from its acceleration; outwards as the curve pulls the hook inwards (v² / r).
      h.along.step(dt, this.accel * 0.35);
      h.across.step(dt, ((this.speed * this.speed) / point.radius) * 0.3);
      const calm = 1 - 0.7 * h.hover;
      h.slot.position.set(point.x, RAIL_Y, point.z);
      h.slot.rotation.y = point.normal;
      h.swing.rotation.set(h.across.angle * calm, 0, h.along.angle * calm);
      // The front garment stands a touch proud and 5% larger; a hovered one rises ~8 px.
      h.swing.position.set(0, h.hover * lift, presentEase * 0.12 + h.hover * 0.1);
      h.swing.scale.setScalar(1 + 0.05 * presentEase);

      // Light: a garment brightens as it turns towards the key light, and the front one is the brightest.
      const toLight = Math.cos(point.normal - KEY_YAW);
      const u = h.material.uniforms;
      u.uTime.value = this.clock;
      u.uHover.value = h.hover;
      u.uCalm.value = calm * (1 + Math.min(1.2, Math.abs(this.speed) * 0.1));
      u.uBend.value = clamp(-h.along.speed * 0.06 - this.speed * 0.008, -0.25, 0.25) * calm;
      u.uFlare.value = clamp(-h.across.angle * 0.25, 0, 0.12);
      u.uLight.value = (0.8 + 0.2 * Math.max(0, toLight)) * (0.93 + 0.07 * presentEase);
      u.uSheen.value = Math.sin(point.normal - KEY_YAW) * 0.7 + 0.35;
      u.uFog.value = fade;
      u.uBlur.value = clamp(places - 0.6, 0, 4) * 0.75;
      h.metal.opacity = 1 - fade;

      // A faint, soft shadow just below the hem, cast away from the key light, following the hem as it swings.
      const reach = HOOK_DROP + PANEL_H * 0.75;
      const side = Math.sin(h.along.angle) * reach;
      const out = -Math.sin(h.across.angle) * reach + h.swing.position.z;
      h.shadow.position.set(
        point.x + Math.cos(point.normal) * side + Math.sin(point.normal) * out - lightX * 0.25,
        FLOOR_Y,
        point.z - Math.sin(point.normal) * side + Math.cos(point.normal) * out - lightZ * 0.25,
      );
      h.shadow.rotation.y = point.normal;
      h.shadowMaterial.uniforms.uOpacity.value = 0.075 * (1 - fade) * (0.75 + 0.25 * Math.max(0, toLight));
    }
    this.placeLabel();
  }

  /** Pin the HTML label to the lower third of the hovered garment. */
  private placeLabel() {
    const label = this.label;
    if (!label) return;
    const hanger = this.hovered === null ? null : this.hangers[this.hovered];
    label.dataset.show = String(!!hanger);
    if (!hanger) return;
    hanger.slot.updateMatrixWorld(true);
    this.labelPoint.set(0, -HOOK_DROP - PANEL_H * 0.84, 0.12);
    hanger.cloth.localToWorld(this.labelPoint).project(this.camera);
    const canvas = this.renderer.domElement;
    const x = ((this.labelPoint.x + 1) / 2) * canvas.clientWidth;
    const y = ((1 - this.labelPoint.y) / 2) * canvas.clientHeight;
    label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  }

  dispose() {
    window.clearTimeout(this.wheelTimer);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerup', this.onUp);
    canvas.removeEventListener('pointercancel', this.onCancel);
    canvas.removeEventListener('wheel', this.onWheel);
    if (this.label) this.label.dataset.show = 'false';
    super.dispose();
  }
}
