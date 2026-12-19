import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  PlaneGeometry,
  CylinderGeometry,
  TubeGeometry,
  CubicBezierCurve3,
  Vector3,
  SphereGeometry,
  OctahedronGeometry,
  EdgesGeometry,
  LineSegments,
  LineBasicMaterial,
  BufferGeometry,
  Material,
  InstancedMesh,
  Matrix4,
  Color,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STACK_FAMILIES } from './stackLayout';
import {
  SKILL_FAMILIES,
  isExploring,
  rotates,
  slotNames,
} from '@/content/skills';

const hues = ['#ff7839', '#58d6ff', '#b3a0ff', '#ffcd57'];
const titles = SKILL_FAMILIES.map((family) => family.badge);
/**
 * Rythme calme : un seul logement change à la fois, sur une seule baie, toutes
 * les `BEAT` secondes. Chaque baie change donc une fois toutes les 4 × BEAT.
 */
const BEAT = 3.5;
/** Durée du fondu d'un logement, en secondes. */
const SLIDE = 1.1;
/** Le fondu est peint en quelques pas : peu de téléversements de texture. */
const SLIDE_STEPS = 12;
const compactNames: Record<string, string> = {
  TypeScript: 'TS',
  'HTML / CSS': 'HTML+CSS',
  'Three.js': 'Three.js',
  'Canvas 2D': 'Canvas',
  'astronomy-engine': 'Astron.',
  'Node.js': 'Node',
  MongoDB: 'Mongo',
  PostgreSQL: 'PG',
  'GitHub Actions': 'Actions',
  'Tailwind CSS': 'Tailwind',
  'satellite.js': 'SGP4',
};
const wideNames: Record<string, string> = {
  'astronomy-engine': 'Astronomy',
  'GitHub Actions': 'GH Actions',
  PostgreSQL: 'Postgres',
  'Tailwind CSS': 'Tailwind',
};

// Un seul atlas par façade. Il ne change que lors d’un filtre, d’une sélection ou d’un changement de format.
function panel(i: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  let last = '';
  const face = new Mesh(
    new PlaneGeometry(1.28, 0.32),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  face.position.set(0.103, 0, 0.199);
  const label = (name: string, small: boolean) =>
    small ? (compactNames[name] ?? name) : (wideNames[name] ?? name);
  function paint(
    bits: number,
    selected: number,
    small: boolean,
    names: readonly string[],
    before: readonly string[],
    slide: number
  ) {
    const key = [bits, selected, small, names.join(','), slide].join('/');
    if (key === last) return;
    last = key;
    ctx.clearRect(0, 0, 1280, 320);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hues[i];
    ctx.font = 'bold 59px Arial';
    ctx.fillText(titles[i], 119, 266, 206);
    names.forEach((name, j) => {
      const x = 452 + (j % 3) * 318,
        y = 84 + Math.floor(j / 3) * 153;
      const on = !!(bits & (1 << j)),
        chosen = selected === j;
      ctx.fillStyle = chosen ? hues[i] : on ? '#f4f8ff' : '#8c9caf';
      const size = small ? 103 : 69;
      // Un nom long se resserre jusqu'à 80 % de sa chasse, puis rapetisse.
      const write = (name: string, dy: number) => {
        const text = label(name, small);
        ctx.font = `600 ${size}px Arial`;
        const width = ctx.measureText(text).width;
        if (width * 0.8 > 275)
          ctx.font = `600 ${Math.floor((size * 275) / (width * 0.8))}px Arial`;
        ctx.fillText(text, x, y - 6 + dy, 275);
      };
      const previous = before[j];
      if (slide < 1 && previous !== name) {
        // Fondu en deux temps : l'ancien nom s'éteint en montant à peine, puis le nouveau s'allume.
        const out = slide < 0.5;
        const p = out ? slide * 2 : (slide - 0.5) * 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 150, y - 66, 300, 108);
        ctx.clip();
        ctx.globalAlpha = out ? 1 - p : p;
        if (out) write(previous, -16 * p);
        else write(name, 16 * (1 - p));
        ctx.restore();
      } else write(name, 0);
      ctx.fillStyle = on || chosen ? hues[i] : '#3e4a5a';
      ctx.beginPath();
      if (isExploring(name)) {
        // Pratique en exploration : jauge en pointillés, comme la mention de la page.
        for (let k = 0; k < 5; k++)
          ctx.roundRect(x - 79 + k * 34, y + 43, 22, 8, 4);
      } else ctx.roundRect(x - 79, y + 43, 158, 8, 4);
      ctx.fill();
      if (chosen) {
        ctx.strokeStyle = hues[i];
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.roundRect(x - 146, y - 67, 292, 130, 14);
        ctx.stroke();
      }
    });
    texture.needsUpdate = true;
  }
  return { face, paint };
}

/**
 * Échanges déjà joués par une baie et avancement du fondu en cours (0 → 1).
 * Les temps `k = 4m + family + 1` reviennent à cette baie : les baies se
 * relaient et ne changent jamais ensemble. `t` vaut 0 en mouvement réduit.
 */
function turnAt(t: number, family: number): { turn: number; slide: number } {
  const k = Math.floor(t / BEAT);
  if (k < family + 1) return { turn: 0, slide: 1 };
  const turn = Math.floor((k - family - 1) / 4) + 1;
  const since = t - (4 * (turn - 1) + family + 1) * BEAT;
  const slide =
    since >= SLIDE
      ? 1
      : Math.round((since / SLIDE) * SLIDE_STEPS) / SLIDE_STEPS;
  return { turn, slide };
}

export function stackModules() {
  const root = new Group();
  const steel = new MeshStandardMaterial({
    color: 0x9caec2,
    metalness: 0.79,
    roughness: 0.31,
  });
  const black = new MeshStandardMaterial({
    color: 0x0c1421,
    metalness: 0.48,
    roughness: 0.37,
  });
  const inset = new MeshStandardMaterial({
    color: 0x202c3b,
    metalness: 0.58,
    roughness: 0.36,
  });
  const dormant = new Color(0x243040);
  const targets: Mesh[] = [];
  const hit = new MeshBasicMaterial({ visible: false });
  const highlight = new MeshBasicMaterial({
    color: 0xfff3cf,
    toneMapped: false,
  });
  const bead = new SphereGeometry(0.011, 10, 7);
  // Les tiroirs restent guidés par les deux montants, même en extraction.
  for (const sign of [-1, 1]) {
    const rail = new Mesh(
      new RoundedBoxGeometry(0.078, 1.52, 0.083, 1, 0.009),
      steel
    );
    rail.position.set(sign * 0.52, 0, -0.52);
    root.add(rail);
  }
  const rows = STACK_FAMILIES.map((family, i) => {
    const row = new Group();
    root.add(row);
    const accent = new MeshBasicMaterial({ color: hues[i], toneMapped: false });
    const enamel = new MeshStandardMaterial({
      color: hues[i],
      metalness: 0.46,
      roughness: 0.29,
    });
    const bins = new Map<Material, BufferGeometry[]>();
    function part(
      mat: Material,
      geo: BufferGeometry,
      x: number,
      y: number,
      z: number
    ) {
      if (!bins.has(mat)) bins.set(mat, []);
      const shape = geo.index ? geo.toNonIndexed() : geo;
      if (shape !== geo) geo.dispose();
      bins.get(mat)!.push(shape.translate(x, y, z));
    }
    function box(
      mat: Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      r = 0.014
    ) {
      part(mat, new RoundedBoxGeometry(w, h, d, 1, r), x, y, z);
    }
    // Châssis embouti, gorge isolante, nez de module et six logements de technologie.
    box(steel, 0, 0, -0.055, 1.52, 0.382, 0.37, 0.045);
    box(black, 0, 0, 0.021, 1.532, 0.368, 0.223, 0.037);
    box(inset, 0, 0, 0.122, 1.505, 0.35, 0.08, 0.031);
    box(black, -0.414, 0, 0.161, 0.308, 0.332, 0.052, 0.034);
    box(accent, -0.718, 0, 0.158, 0.014, 0.235, 0.024);
    box(enamel, -0.743, 0, -0.064, 0.05, 0.312, 0.31, 0.022);
    const { face, paint } = panel(i);
    row.add(face);
    for (const [j, name] of family.techs.entries()) {
      const x = -0.085 + (j % 3) * 0.318,
        y = 0.076 - Math.floor(j / 3) * 0.153;
      box(steel, x, y, 0.164, 0.307, 0.146, 0.039, 0.014);
      box(black, x, y, 0.171, 0.299, 0.138, 0.049, 0.012);
      const proxy = new Mesh(new PlaneGeometry(0.312, 0.15), hit);
      proxy.position.set(x, y, 0.202);
      proxy.userData = { part: i, component: j };
      proxy.name = name;
      targets.push(proxy);
      row.add(proxy);
    }
    const cover = new Mesh(new PlaneGeometry(1.51, 0.375), hit);
    cover.position.z = 0.19;
    cover.userData = { part: i, component: -1 };
    targets.push(cover);
    row.add(cover);
    const x = -0.418;
    if (i === 0) {
      box(steel, x, 0.04, 0.203, 0.229, 0.163, 0.03);
      box(black, x, 0.04, 0.222, 0.207, 0.142, 0.017);
      box(accent, x, 0.086, 0.234, 0.18, 0.025, 0.01);
      box(steel, x - 0.052, 0.014, 0.234, 0.072, 0.077, 0.01);
      for (let j = 0; j < 3; j++)
        box(
          steel,
          x + 0.043,
          0.042 - j * 0.028,
          0.234,
          0.078 - j * 0.014,
          0.012,
          0.01
        );
    } else if (i === 1) {
      const gem = new Mesh(new OctahedronGeometry(0.106), enamel);
      gem.position.set(x, 0.04, 0.235);
      gem.rotation.set(0.31, 0.44, 0.17);
      gem.add(
        new LineSegments(
          new EdgesGeometry(gem.geometry),
          new LineBasicMaterial({ color: 0xadf6ff })
        )
      );
      row.add(gem);
    } else if (i === 2) {
      for (let j = -1; j < 2; j++) {
        part(
          steel,
          new CylinderGeometry(0.094, 0.094, 0.043, 32),
          x,
          0.04 + j * 0.056,
          0.225
        );
        if (j < 1)
          part(
            accent,
            new CylinderGeometry(0.084, 0.084, 0.013, 32),
            x,
            0.068 + j * 0.056,
            0.225
          );
      }
    } else {
      // Trois étapes du contrôle de livraison.
      for (let j = -1; j <= 1; j++) {
        part(
          accent,
          new CylinderGeometry(0.026, 0.026, 0.023, 24).rotateX(Math.PI / 2),
          x + j * 0.091,
          0.052,
          0.221
        );
        if (j < 1)
          box(steel, x + j * 0.091 + 0.0455, 0.052, 0.209, 0.085, 0.014, 0.016);
      }
    }
    // Chaque sortie relie un logement à son propre contact du connecteur arrière.
    const paths = family.techs.map((_, j) => {
      const side = j % 3 === 0 ? -1 : j % 3 === 2 ? 1 : j < 3 ? -1 : 1;
      const n = side < 0 ? [0, 1, 3].indexOf(j) : [2, 4, 5].indexOf(j);
      const y = 0.088 - n * 0.088;
      const curve = new CubicBezierCurve3(
        new Vector3(0.749 * side, y, 0.032),
        new Vector3(1.017 * side, y, 0.032),
        new Vector3(1.015 * side, y, -0.365),
        new Vector3(0.681 * side, y, -0.365)
      );
      box(steel, 0.762 * side, y, 0.032, 0.066, 0.059, 0.067);
      box(black, 0.721 * side, y, -0.365, 0.147, 0.058, 0.068);
      box(enamel, 0.793 * side, y, 0.032, 0.046, 0.039, 0.043);
      return curve;
    });
    box(black, 0, 0, -0.324, 1.383, 0.304, 0.167, 0.023);
    box(steel, 0, 0, -0.342, 1.407, 0.278, 0.068);
    const guides = [-1, 1].map((side) => {
      const guide = new Mesh(
        new RoundedBoxGeometry(0.065, 0.085, 1, 1, 0.007),
        black
      );
      guide.position.x = side * 0.52;
      row.add(guide);
      return guide;
    });
    for (const [mat, geos] of bins) {
      const mesh = new Mesh(mergeGeometries(geos), mat);
      row.add(mesh);
      for (const geo of geos) geo.dispose();
    }
    const wires = new InstancedMesh(
      new TubeGeometry(
        new CubicBezierCurve3(
          new Vector3(0.749, 0, 0.032),
          new Vector3(1.017, 0, 0.032),
          new Vector3(1.015, 0, -0.365),
          new Vector3(0.681, 0, -0.365)
        ),
        32,
        0.015,
        8
      ),
      new MeshStandardMaterial({ metalness: 0.32, roughness: 0.32 }),
      6
    );
    const packets = new InstancedMesh(bead, highlight, 6);
    const m = new Matrix4(),
      pos = new Vector3(),
      color = new Color(hues[i]);
    // Demi-tour autour de z, sans matrice de réflexion.
    paths.forEach(({ v0 }, j) => {
      wires.setMatrixAt(
        j,
        m.makeRotationZ(v0.x < 0 ? Math.PI : 0).setPosition(0, v0.y, 0)
      );
      wires.setColorAt(j, color);
    });
    packets.frustumCulled = false;
    row.add(wires, packets);
    let previous = -1;
    return (
      t: number,
      mask: readonly boolean[] | null,
      small: boolean,
      focus: number,
      selected: number,
      component: number,
      amount: number
    ) => {
      const active = selected === i;
      let bits = 0;
      paths.forEach((curve, j) => {
        const on =
          (!mask || mask[i * 6 + j]) &&
          (!active || component < 0 || component === j);
        if (on) bits |= 1 << j;
        const phase = (t * 0.46 + i * 0.21 + (j % 3) * 0.072) % 1;
        curve.getPointAt(1 - phase, pos);
        const size = on ? Math.min(1.64, phase * 18, (1 - phase) * 18) : 0;
        packets.setMatrixAt(j, m.makeScale(size, size, size).setPosition(pos));
      });
      packets.instanceMatrix.needsUpdate = true;
      if (bits !== previous) {
        for (let j = 0; j < 6; j++)
          wires.setColorAt(j, bits & (1 << j) ? color : dormant);
        if (wires.instanceColor) wires.instanceColor.needsUpdate = true;
        previous = bits;
      }
      // Défilement seulement au repos : le filtre, l'inspection et le mouvement
      // réduit lisent la façade de base, celle des boutons et du masque.
      const skills = SKILL_FAMILIES[i];
      const free =
        !mask && selected < 0 && focus <= 0.05 && t > 0 && rotates(skills);
      const { turn, slide } = free ? turnAt(t, i) : { turn: 0, slide: 1 };
      paint(
        bits,
        active ? component : -1,
        small,
        free ? slotNames(skills, turn) : family.techs,
        free && turn > 0 ? slotNames(skills, turn - 1) : family.techs,
        slide
      );
      const lift = active ? focus * (0.12 + amount * 0.29) : 0;
      row.position.set(
        (i % 2 ? -0.032 : 0.032) * (small ? 0 : 1),
        (1.5 - i) * 0.459,
        (i - 1.5) * 0.045 + lift
      );
      for (const guide of guides) {
        const depth = row.position.z + 0.52 - 0.35;
        guide.scale.z = depth;
        guide.position.z = -0.35 - depth / 2;
        guide.position.x = Math.sign(guide.position.x) * 0.52 - row.position.x;
      }
      accent.color.copy(bits || active ? color : dormant);
    };
  });
  return {
    root,
    targets,
    step(
      t: number,
      mask: readonly boolean[] | null,
      small: boolean,
      focus: number,
      selected: number,
      component: number,
      amount: number
    ) {
      rows.forEach((update) =>
        update(t, mask, small, focus, selected, component, amount)
      );
    },
  };
}
