import {
  Group,
  Mesh,
  Points,
  LineSegments,
  InstancedMesh,
  Raycaster,
  Vector2,
  type Camera,
} from 'three';
import type { architecture } from './Architecture';
import { spiral } from './Spiral';
import { stackModules } from './StackModules';
import { sculpturePresence } from './grounding';

export interface DuoFrame {
  stack: number;
  galaxy: number;
  t: number;
  radii: readonly number[];
  radius: number;
  unit: number;
  dx: number;
  maxWidth: number;
  dy: number;
  yaw: number;
  pitch: number;
  mask: readonly boolean[] | null;
  small: boolean;
  inspection: number;
  selected: number;
  component: number;
  amount: number;
  turn: number;
}

export class Duo {
  presence = 1;
  private galaxy?: ReturnType<typeof spiral>;
  private stack?: ReturnType<typeof stackModules>;
  private previousStack?: ReturnType<typeof architecture>;
  private previousSky?: ReturnType<typeof spiral>;
  private current?: Group;
  private bar?: HTMLElement;
  private chapter = 'Galaxy';
  private before = false;
  private ray = new Raycaster();
  constructor(private readonly anchor: Group) {
    document.documentElement.dataset.duo = 'final';
    document.documentElement.dataset.duoView = '1';
    if (import.meta.env.DEV && location.pathname === '/comparateur') {
      const bar = document.createElement('nav');
      this.bar = bar;
      bar.setAttribute('aria-label', 'Comparateur 3D');
      bar.style.cssText =
        'position:fixed;bottom:max(10px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:4px;padding:4px;border-radius:22px;background:#101620;z-index:99999;width:max-content;max-width:96vw';
      for (const [i, name] of ['Galaxy', 'Stack', 'R2', 'Final'].entries()) {
        const b = document.createElement('button');
        b.textContent = name;
        b.style.cssText =
          'font:600 13px system-ui;padding:9px clamp(8px,2vw,14px);border-radius:20px;border:0;cursor:pointer';
        b.onclick = async () => {
          if (i < 2) {
            this.chapter = name;
            const section = document.getElementById(name.toLowerCase());
            if (section)
              window.scrollTo({
                top: section.getBoundingClientRect().top + scrollY,
                behavior: 'instant',
              });
          } else if (i === 2) {
            const { architecture } = await import('./Architecture');
            if (!bar.isConnected) return;
            this.previousStack ??= architecture(0);
            this.before = true;
          } else this.before = false;
          this.paint();
        };
        bar.append(b);
      }
      this.paint();
      document.body.append(bar);
    }
  }
  private paint() {
    this.bar?.querySelectorAll('button').forEach((b, i) => {
      const on =
        i < 2 ? b.textContent === this.chapter : this.before === (i === 2);
      b.style.background = on ? '#feaf63' : '#283344';
      b.style.color = on ? '#101620' : 'white';
      b.setAttribute('aria-pressed', String(on));
    });
  }
  pick(x: number, y: number, camera: Camera) {
    if (!this.current?.visible) return undefined;
    this.current.updateWorldMatrix(true, true);
    this.ray.setFromCamera(new Vector2(x, y), camera);
    if (this.stack && this.current === this.stack.root) {
      const hit = this.ray.intersectObjects(this.stack.targets, false)[0];
      if (!hit) return null;
      const { part, component } = hit.object.userData;
      return { part: Number(part), component: Number(component) };
    }
    if (this.galaxy && this.current === this.galaxy.root) {
      const part = this.galaxy.pick(this.ray);
      return part === null ? null : { part, component: -1 };
    }
    return undefined;
  }
  prepare(part: 'stack' | 'galaxy', small: boolean) {
    if (part === 'galaxy') {
      if (this.galaxy) return;
      this.galaxy = spiral(true);
      this.galaxy.step(0, [], false, 274);
      return this.galaxy.root;
    }
    if (this.stack) return;
    this.stack = stackModules();
    this.stack.step(0, null, small, 0, -1, -1, 0);
    return this.stack.root;
  }
  update(old: Group, f: DuoFrame) {
    // Deux silhouettes indépendantes ne doivent pas s'interpénétrer.
    // Raccord réversible de part et d'autre d'une même taille minimale.
    const mix = Math.max(f.stack, f.galaxy);
    const incoming = mix >= 0.42;
    const phase = incoming ? (mix - 0.42) / 0.58 : 1 - mix / 0.42;
    const k = sculpturePresence(phase);
    this.presence = k;
    old.visible = !incoming;
    old.scale.setScalar(incoming ? 1 : k);
    if (this.current) this.current.visible = false;
    if (this.bar) this.bar.style.display = f.inspection > 0 ? 'none' : 'flex';
    if (!incoming) return;
    const galaxy = f.galaxy > 0;
    const name = galaxy ? 'Galaxy' : 'Stack';
    if (k > 0.95 && this.chapter !== name) {
      this.chapter = name;
      this.paint();
    }
    const before = this.before && !f.inspection;
    const obj = galaxy
      ? (before
          ? (this.previousSky ??= spiral())
          : (this.galaxy ??= spiral(true))
        ).root
      : (before ? this.previousStack! : (this.stack ??= stackModules())).root;
    if (!obj.parent) {
      obj.traverse((node) => {
        node.userData.duoPrototype = true;
      });
      this.anchor.add(obj);
    }
    this.current = obj;
    obj.visible = true;
    obj.position.set(f.dx, f.dy, 0);
    const radius = f.radius * k;
    obj.scale.setScalar((radius / f.unit) * (before && !galaxy ? 0.877 : 1));
    const yaw = f.yaw * (1 - f.inspection);
    const pitch = f.pitch * (1 - f.inspection);
    if (galaxy) {
      obj.rotation.set(
        pitch,
        yaw - (f.small && !before ? 0 : 0.29) * (1 - f.inspection),
        0
      );
      if (before) this.previousSky?.step(f.t, f.radii, false, radius);
      else {
        const system = f.inspection > 0.5 && f.selected === 2;
        const core = f.inspection > 0.5 && f.selected === 1;
        const zoom = core
          ? 1.26 + f.amount * 0.55
          : 1 + f.inspection * f.amount * 0.11;
        obj.scale.multiplyScalar(zoom);
        this.galaxy?.step(
          f.t,
          f.radii,
          system,
          radius * zoom,
          f.inspection * f.amount,
          f.turn * f.inspection,
          f.inspection > 0.5 && f.selected === 0
        );
      }
    } else if (before) {
      obj.rotation.set(
        0.16 + pitch,
        yaw - 0.045 + 0.085 * Math.sin(f.t * 0.47),
        0
      );
      this.previousStack?.step(f.t, f.mask, -1);
    } else {
      const angle = f.small ? 0 : -0.11;
      if (f.small)
        obj.scale.x *= Math.min(
          1.39,
          (f.maxWidth * 0.5) / Math.max(1, f.radius)
        );
      obj.rotation.set(
        (f.small ? 0.045 : 0.115) + pitch * 0.55,
        angle +
          yaw * 0.65 +
          0.067 * Math.sin(f.t * 0.48) +
          f.inspection * f.turn * 0.28,
        0
      );
      this.stack?.step(
        f.t,
        f.mask,
        f.small,
        f.inspection,
        f.inspection > 0.05 ? f.selected : -1,
        f.component,
        f.amount
      );
    }
  }
  dispose() {
    this.bar?.remove();
    delete document.documentElement.dataset.duo;
    delete document.documentElement.dataset.duoView;
    for (const m of [
      this.galaxy,
      this.stack,
      this.previousSky,
      this.previousStack,
    ]) {
      if (!m) continue;
      m.root.removeFromParent();
      m.root.traverse((o) => {
        if (
          o instanceof Mesh ||
          o instanceof Points ||
          o instanceof LineSegments
        ) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof InstancedMesh) o.dispose();
        }
      });
    }
  }
}
