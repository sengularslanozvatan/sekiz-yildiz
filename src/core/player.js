// Birinci şahıs bakış: göz hizasındaki kamera, yürüme, bakma ve dokunulan yere yürüme.
// Kamera sallanmaz (mide bulantısını önlemek için); dönüş ve hız yumuşaktır.

import * as THREE from 'three';
import { V2 } from './nav.js';

export const SPEED = 2.3;
export const EYE = 1.6;
const PITCH_MAX = THREE.MathUtils.degToRad(68);

const angleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const lerpAngle = (a, b, t) => a + angleDiff(a, b) * t;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

export class Player {
  constructor(nav, camera) {
    this.nav = nav;
    this.cam = camera;
    this.pos = new V2();
    this.yaw = 0;            // 0: -Z yönüne bakar
    this.pitch = 0;
    this.height = 0;         // ayağın altındaki zemin yüksekliği
    this.move = new V2();    // x: yana, y: ileri (-1..1)
    this.floorAt = () => 0;
    this.onArrived = null;
    this._vel = new V2();
    this._path = [];
    this._i = 0;
    this._face = null;
    this._focus = false;
    this._tween = null;
    this._stuck = 0;
  }

  place(p, yaw) {
    this.pos = p.clone();
    this.yaw = yaw;
    this.pitch = 0;
    this._vel = new V2();
    this.height = this.floorAt(p);
    this._apply();
  }

  forward() { return new V2(-Math.sin(this.yaw), -Math.cos(this.yaw)); }

  eye() { return new THREE.Vector3(this.pos.x, this.height + EYE, this.pos.y); }

  look(dxDeg, dyDeg) {
    if (this._focus) return;
    this.yaw -= THREE.MathUtils.degToRad(dxDeg);
    this.pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, this.pitch - THREE.MathUtils.degToRad(dyDeg)));
    this._face = null;
  }

  /** Verilen yola yürür; varınca onArrived çağrılır. face: varınca bakılacak nokta (Vector3). */
  walkTo(points, face = null) {
    this._path = points;
    this._i = points.length > 1 ? 1 : 0;
    this._face = face;
  }

  stopWalk() { this._path = []; this._face = null; }

  walking() { return this._path.length > 0 && this._i < this._path.length; }

  face(target) { this._face = target.clone(); }

  _arrive() {
    this._path = [];
    const cb = this.onArrived;
    if (cb) cb();
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    if (this._tween) this._stepTween(dt);
    if (this._focus) return;
    let desired = new V2();
    if (this.move.len() > 0.05) {
      this._path = [];
      const f = this.forward(), r = new V2(-f.y, f.x);
      desired = f.mul(this.move.y).add(r.mul(this.move.x)).mul(SPEED);
    } else if (this.walking()) {
      const target = this._path[this._i];
      const to = target.sub(this.pos), d = to.len();
      const last = this._i === this._path.length - 1;
      if (d < (last ? 0.1 : 0.3) || (this._stuck > 0.35 && d < (last ? 0.45 : 0.6))) {
        this._i++;
        this._stuck = 0;
        if (this._i >= this._path.length) this._arrive();
      } else {
        desired = to.mul(1 / d).mul(SPEED * (last ? Math.min(1, Math.max(0.35, d / 0.5)) : 1));
        const want = Math.atan2(-to.x, -to.y);
        this.yaw = lerpAngle(this.yaw, want, 1 - Math.exp(-3 * dt));
      }
    }
    this._vel = this._vel.lerp(desired, 1 - Math.exp(-10 * dt));
    const before = this.pos.clone();
    const sp = this._vel.len();
    if (sp > 0.001) {
      const steps = Math.max(1, Math.ceil(sp * dt / 0.08));
      for (let i = 0; i < steps; i++) this.pos = this.nav.pushOut(this.pos.add(this._vel.mul(dt / steps)));
    }
    // yol üzerinde bir engele takıldıysa (ilerleyemiyorsa) bunu say
    if (this.walking() && desired.len() > 0.2 && this.pos.dist(before) < desired.len() * dt * 0.25) {
      this._stuck += dt;
      if (this._stuck > 1.6) { this._stuck = 0; this._arrive(); }
    } else this._stuck = Math.max(0, this._stuck - dt);
    if (this._face && !this.walking()) {
      const to = this._face.clone().sub(this.eye());
      const wy = Math.atan2(-to.x, -to.z), wp = Math.atan2(to.y, Math.hypot(to.x, to.z));
      this.yaw = lerpAngle(this.yaw, wy, 1 - Math.exp(-6 * dt));
      this.pitch += (Math.min(PITCH_MAX, Math.max(-PITCH_MAX, wp)) - this.pitch) * (1 - Math.exp(-6 * dt));
      if (Math.abs(angleDiff(this.yaw, wy)) < 0.01 && Math.abs(this.pitch - wp) < 0.01) this._face = null;
    }
    const h = this.floorAt(this.pos);
    this.height += (h - this.height) * (1 - Math.exp(-14 * dt));
    this._apply();
  }

  _apply() {
    if (this._focus) return;
    const t = this.viewTransform();
    this.cam.position.copy(t.p);
    this.cam.quaternion.copy(t.q);
  }

  viewTransform() {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return { p: this.eye(), q };
  }

  /** Kamerayı bir bulmacanın önüne taşır (p: konum, q: yön); oyuncu yerinde kalır. */
  focusOn(p, q, time = 0.45) {
    this._focus = true;
    this._vel = new V2();
    this._tween = { from: { p: this.cam.position.clone(), q: this.cam.quaternion.clone() }, to: { p: p.clone(), q: q.clone() }, t: 0, time, done: null };
  }

  /** Odakta bakışı doğrudan değiştirmek için (sedire uzanmak gibi). */
  focusLook(p, q) {
    if (this._tween) return;
    this.cam.position.copy(p);
    this.cam.quaternion.copy(q);
  }

  unfocus(time = 0.4) {
    const v = this.viewTransform();
    this._tween = { from: { p: this.cam.position.clone(), q: this.cam.quaternion.clone() }, to: v, t: 0, time, done: () => { this._focus = false; } };
  }

  inFocus() { return this._focus; }

  _stepTween(dt) {
    const tw = this._tween;
    tw.t = Math.min(1, tw.t + dt / tw.time);
    const k = ease(tw.t);
    this.cam.position.lerpVectors(tw.from.p, tw.to.p, k);
    this.cam.quaternion.slerpQuaternions(tw.from.q, tw.to.q, k);
    if (tw.t >= 1) {
      this._tween = null;
      if (tw.done) tw.done();
    }
  }
}

/** Bir noktadan hedefe bakan dönüş (kamera için). */
export function lookQuat(from, to) {
  const m = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
