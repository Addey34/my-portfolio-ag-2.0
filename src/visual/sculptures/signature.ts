import { Group } from 'three';
import { alloy, palette, ribbon, tau, type Rail } from './alloy';

/** Monogramme AG en lames argent et cuivre entrelacées. */
export function signature() {
  const root = new Group(),
    arch = new Group(),
    bow = new Group(),
    key = new Group();
  root.add(arch, bow, key);
  const { silver, ink, gold, hot } = palette(),
    pale = alloy(0xffda96, 0x331600),
    steel = alloy(0x758fad);
  const spine: Rail[] = [
    [-1, -0.55, -0.75, -0.55, 0.14],
    [-0.954, -0.45, -0.708, -0.45, 0.16],
  ];
  // Intrados et extrados concentriques au sommet de la voûte.
  for (let i = 0; i <= 36; i++) {
    const a = 2.72 - (2.3 * i) / 36;
    const x = Math.cos(a),
      y = Math.sin(a);
    spine.push([
      -0.363 + 0.245 * x,
      0.34 + 0.245 * y,
      -0.363 + 0.034 * x,
      0.34 + 0.034 * y,
      0.232 + 0.029 * x,
    ]);
  }
  spine.push(
    [0.239, -0.46, -0.006, -0.46, 0.11],
    [0.28, -0.55, 0.033, -0.55, 0.095]
  );
  ribbon(arch, spine, silver, steel, ink, gold);
  const ring: Rail[] = [];
  for (let i = 0; i <= 144; i++) {
    const u = i / 144,
      a = 0.699 + (tau - 0.699) * u;
    const x = Math.cos(a),
      y = Math.sin(a),
      r = 0.366 - 0.032 * Math.sin(Math.PI * u);
    ring.push([
      0.401 + 0.563 * x,
      0.563 * y,
      0.401 + r * Math.cos(a - 0.49 * u),
      r * Math.sin(a - 0.49 * u),
      -0.125 + 0.054 * x,
    ]);
  }
  // Terminaison radiale à mi-hauteur, retour en biseau vers le centre.
  ring[144] = [0.964, 0, 0.739, -0.173, -0.071];
  ring.push([0.428, 0, 0.331, -0.173, 0.006]);
  ribbon(bow, ring, gold, pale, ink, hot);
  ribbon(
    key,
    [
      [-0.651, -0.239, -0.567, -0.075, 0.26],
      [-0.425, -0.239, -0.425, -0.075, 0.302],
      [0.087, -0.239, 0.016, -0.075, 0.27],
    ],
    gold,
    pale,
    ink,
    hot
  );
  let start: number | undefined;
  return {
    root,
    step(t: number) {
      if (t && start === undefined) start = t;
      const u = t ? Math.min(1, (t - (start ?? 0)) / 1.55) : 1;
      const open =
        (1 - u) ** 3 + 0.68 * Math.pow((1 - Math.cos(t * 0.74)) / 2, 6);
      bow.rotation.z = -0.31 * open;
      bow.position.set(
        0.401 * (1 - Math.cos(bow.rotation.z)) + 0.045 * open,
        -0.401 * Math.sin(bow.rotation.z),
        -0.15 * open
      );
      arch.rotation.y = -0.12 * open;
      key.position.set(-0.048 * open, 0, 0.14 * open);
    },
  };
}
