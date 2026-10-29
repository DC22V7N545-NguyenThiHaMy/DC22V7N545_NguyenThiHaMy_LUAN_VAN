import * as THREE from 'three';
import { Stage, clothMaterial, loadTexture } from './stage';

export interface RingItem { id: number; name: string; price: string; texture: string }

const W = 1.5;
const H = 2.0;

/**
 * The shopper's picks arranged on a slowly turning ring, like a carousel in a boutique window.
 * The garment at the front is larger and fully lit; drag to spin, click the front one (or any one) to open it.
 */
export class Ring extends Stage {
  private panels: { mesh: THREE.Mesh; material: THREE.ShaderMaterial; item: RingItem }[] = [];
  private group = new THREE.Group();
  private angle = 0;
  private spin = 0;
  private drag: { x: number; angle: number; moved: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private front = -1;
  private radius: number;

  constructor(host: HTMLElement, items: RingItem[], private onFront: (item: RingItem) => void, private onOpen: (item: RingItem) => void) {
    super(host, 32);
    this.radius = Math.min(3.0, Math.max(2.2, items.length * 0.33));
    this.camera.position.set(0, 1.1, this.radius + 6.2);
    this.camera.lookAt(0, 0.3, 0);
    const geometry = new THREE.PlaneGeometry(W, H, 12, 16);
    geometry.translate(0, -H / 2 + 1, 0);
    items.forEach((item, i) => {
      const material = clothMaterial(loadTexture(item.texture, aspect => { material.uniforms.uImageAspect.value = aspect; }), W, H);
      material.uniforms.uPhase.value = i * 1.9;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.index = i;
      this.group.add(mesh);
      this.panels.push({ mesh, material, item });
    });
    this.scene.add(this.group);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', event => {
      this.drag = { x: event.clientX, angle: this.angle, moved: 0 };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!this.drag) return;
      this.drag.moved = Math.max(this.drag.moved, Math.abs(event.clientX - this.drag.x));
      const next = this.drag.angle + (event.clientX - this.drag.x) / canvas.clientWidth * Math.PI * 1.4;
      this.spin = next - this.angle;
      this.angle = next;
    });
    canvas.addEventListener('pointerup', () => {
      const drag = this.drag;
      this.drag = null;
      if (drag && drag.moved < 6) {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hit = this.raycaster.intersectObjects(this.panels.map(p => p.mesh))[0];
        if (hit) this.onOpen(this.panels[hit.object.userData.index as number].item);
      }
    });
    this.startLoop();
  }

  protected onResize(w: number, h: number) {
    // Pull back until the whole ring (its widest point plus half a garment) fits the frame's width.
    const halfWidth = this.radius + W * 0.75;
    const fit = halfWidth / (Math.tan(THREE.MathUtils.degToRad(16)) * (w / h));
    this.camera.position.z = Math.max(this.radius + 5.2, fit);
    this.camera.lookAt(0, 0.3, 0);
  }

  /** Turn by one garment (arrow buttons). */
  step(direction: number) {
    this.spin += direction * (Math.PI * 2 / this.panels.length) * 0.12;
  }

  protected update(dt: number) {
    if (!this.drag) {
      this.angle += this.spin;
      this.spin *= 0.9;
      if (Math.abs(this.spin) < 0.0005) this.angle += dt * 0.12; // the window display turns slowly by itself
    }
    const count = this.panels.length;
    let best = -1;
    let bestZ = -Infinity;
    this.panels.forEach((panel, i) => {
      const a = this.angle + (i / count) * Math.PI * 2;
      const x = Math.sin(a) * this.radius;
      const z = Math.cos(a) * this.radius;
      panel.mesh.position.set(x, 0, z);
      panel.mesh.rotation.y = a;                         // each garment faces outwards
      const facing = (z / this.radius + 1) / 2;          // 1 at the front, 0 at the back
      panel.mesh.scale.setScalar(0.82 + 0.3 * facing * facing);
      panel.material.uniforms.uOpacity.value = 0.35 + 0.65 * facing;
      panel.material.uniforms.uTime.value = this.clock;
      panel.material.uniforms.uSheen.value = Math.sin(a) * 0.6 + 0.3;
      if (z > bestZ) { bestZ = z; best = i; }
    });
    if (best !== this.front) {
      this.front = best;
      this.onFront(this.panels[best].item);
    }
  }
}
