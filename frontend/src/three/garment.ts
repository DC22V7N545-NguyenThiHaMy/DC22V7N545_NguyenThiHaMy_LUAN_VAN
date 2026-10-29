import * as THREE from 'three';
import { Stage, clothMaterial, loadTexture } from './stage';

const W = 3.0;
const H = 4.0;

/**
 * Product photo as a piece of fabric on a dress form: it leans toward the pointer, can be turned by dragging and springs
 * back, and a band of light slides over it as it turns. A press without dragging asks for the zoom view.
 */
export class Garment extends Stage {
  private mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private shadow: THREE.Mesh;
  private turn = 0;
  private drag: { x: number; turn: number; moved: number } | null = null;
  private rotation = new THREE.Vector2();

  constructor(host: HTMLElement, url: string, private onReady: () => void, private onPress: () => void) {
    super(host, 28);
    this.camera.position.set(0, 0, 9.4);
    const texture = loadTexture(url, aspect => { this.material.uniforms.uImageAspect.value = aspect; this.onReady(); });
    this.material = clothMaterial(texture, W, H);
    this.material.uniforms.uBend.value = 0.035;
    const geometry = new THREE.PlaneGeometry(W, H, 24, 32);
    geometry.translate(0, -H / 2, 0);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.y = H / 2;
    this.scene.add(this.mesh);
    // A soft contact shadow under the hem.
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.8), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'precision highp float; varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * vec2(1.0, 2.6)); gl_FragColor = vec4(0.11, 0.1, 0.09, 0.32 * smoothstep(0.5, 0.0, d)); }',
    }));
    this.shadow.position.set(0, -H / 2 - 0.12, -0.4);
    this.shadow.rotation.x = -1.2;
    this.scene.add(this.shadow);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', event => {
      this.drag = { x: event.clientX, turn: this.turn, moved: 0 };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (!this.drag) return;
      this.drag.moved = Math.max(this.drag.moved, Math.abs(event.clientX - this.drag.x));
      this.turn = THREE.MathUtils.clamp(this.drag.turn + (event.clientX - this.drag.x) / canvas.clientWidth * 2.4, -1.1, 1.1);
    });
    canvas.addEventListener('pointerup', () => {
      if (this.drag && this.drag.moved < 6) this.onPress();
      this.drag = null;
    });
    this.startLoop();
  }

  protected onResize(w: number, h: number) {
    // Fit the 3:4 panel to the frame with a little air around it.
    const fit = Math.max(H / (2 * Math.tan(THREE.MathUtils.degToRad(14))) * 1.12, W / (2 * Math.tan(THREE.MathUtils.degToRad(14)) * (w / h)) * 1.12);
    this.camera.position.z = fit;
  }

  protected update(dt: number) {
    if (!this.drag) this.turn *= 1 - Math.min(1, dt * 3.5); // spring back to face the shopper
    const lean = this.pointerInside && !this.drag ? this.pointer : new THREE.Vector2();
    this.rotation.x += (lean.y * -0.12 - this.rotation.x) * Math.min(1, dt * 6);
    this.rotation.y += (lean.x * 0.28 + this.turn - this.rotation.y) * Math.min(1, dt * 6);
    this.mesh.rotation.set(this.rotation.x, this.rotation.y, 0);
    this.material.uniforms.uTime.value = this.clock;
    this.material.uniforms.uSheen.value = 0.35 + this.rotation.y * 0.8;
    this.material.uniforms.uCalm.value = this.drag ? 1.6 : 0.8;
  }
}
