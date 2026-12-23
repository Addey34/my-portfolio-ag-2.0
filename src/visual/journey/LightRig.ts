import {
  AmbientLight,
  Color,
  Group,
  HemisphereLight,
  PointLight,
  SpotLight,
} from 'three';

/** Ligne de sol du studio et mur du fond, en unités du monde. */
export const FLOOR_Y = -3.15;
export const WALL_Z = -15;

const TONES: Record<string, string> = {
  amber: '#ffab56',
  ice: '#72ceff',
  studio: '#e4edff',
};

function spot(color: string, power: number, angle: number, penumbra: number) {
  return new SpotLight(color, power, 70, angle, penumbra, 2);
}

/**
 * Éclairage qui accompagne la sculpture : clé chaude, contre-jour froid et
 * face douce. En studio, la clé descend vers le sol et le contre-jour prend la
 * couleur du chapitre. Aucune ombre portée : le sol porte une ombre de contact.
 *
 * Le nombre de lumières ne change jamais après la construction, sinon chaque
 * matière serait recompilée.
 */
export class LightRig {
  readonly group = new Group();
  private readonly key: SpotLight;
  private readonly rim: SpotLight;
  private readonly front: SpotLight;
  private readonly wash?: SpotLight;
  private readonly cold = new Color('#9db8ff');

  constructor(
    private readonly studio: boolean,
    /** Halo du mur : seulement pour le décor. */
    wash = false
  ) {
    const base = studio ? [0.5, 0.3, 0.4] : [1, 1, 1];
    const key = new PointLight('#f0e5d4', 32 * base[1], 22);
    key.position.set(-4, 4.5, 6);
    const rim = new PointLight('#b7d1e8', 19 * base[2], 18);
    rim.position.set(4, 1, -3);
    this.key = spot('#fff0dc', 1250, studio ? 0.55 : 0.62, 0.5);
    this.rim = studio
      ? spot('#6f8fe0', 360, 0.3, 0.85)
      : spot('#9bb0dc', 525, 0.34, 0.85);
    this.front = spot(TONES.studio, studio ? 495 : 210, 0.7, 1);
    this.group.add(
      new AmbientLight('#aab8ca', 0.42 * base[0]),
      new HemisphereLight('#7f93b3', '#0b0d12', 0.5),
      key,
      rim,
      this.key,
      this.key.target,
      this.rim,
      this.rim.target,
      this.front,
      this.front.target
    );
    if (wash) {
      this.wash = spot('#a9bbd9', 300, 1, 1);
      this.group.add(this.wash, this.wash.target);
    }
  }

  /** Vise la sculpture en (x, y) ; `drop` abaisse la face douce vers le socle. */
  aim(x: number, y: number, drop: number): void {
    const { key, rim, front, wash, studio } = this;
    if (studio) {
      key.position.set(x - 3.2, FLOOR_Y + 14, 6.5);
      key.target.position.set(x, FLOOR_Y + 1.5, 0);
      rim.position.set(x + 7, 3.5, -8);
      rim.target.position.set(x, 0, 0);
    } else {
      key.position.set(x - 7, y + 13, 6.5);
      key.target.position.set(x, y, 0);
      rim.position.set(x + 7, y + 3.5, -8);
      rim.target.position.set(x, y, 0);
    }
    front.position.set(x - (studio ? 3.9 : 3.5), y + drop + 2.2, 12);
    front.target.position.set(x, y + drop, 0);
    wash?.position.set(x + 2, FLOOR_Y + 11, -3);
    wash?.target.position.set(x + 1, FLOOR_Y + 6.5, WALL_Z);
  }

  setAccent(accent: Color): void {
    if (this.studio) this.rim.color.copy(accent).lerp(this.cold, 0.55);
  }

  /** Lumière choisie dans la vue 3D. */
  setTone(tone: string): void {
    this.front.color.set(TONES[tone] ?? TONES.studio);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((node) => {
      if (node instanceof SpotLight || node instanceof PointLight)
        node.dispose();
    });
  }
}
