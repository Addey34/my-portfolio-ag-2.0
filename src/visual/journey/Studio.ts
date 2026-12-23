import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';
import { FLOOR_Y, LightRig, WALL_Z } from './LightRig';

/** Part de la définition de l'écran où le décor est calculé : il ne contient que des dégradés. */
const BAKE_SCALE = 0.5;

/** Cyclorama : sol plat, raccord courbe, puis mur vertical. */
function createCove(): BufferGeometry {
  const width = 160,
    front = 30,
    radius = 9,
    wallTop = 46,
    steps = 28;
  const profile: Array<[z: number, y: number]> = [
    [front, 0],
    [WALL_Z + radius, 0],
  ];
  for (let i = 1; i <= steps; i++) {
    const angle = (i / steps) * (Math.PI / 2);
    profile.push([
      WALL_Z + radius - Math.sin(angle) * radius,
      radius - Math.cos(angle) * radius,
    ]);
  }
  profile.push([WALL_Z, wallTop]);
  const positions: number[] = [];
  const indices: number[] = [];
  profile.forEach(([z, y], i) => {
    positions.push(-width / 2, y, z, width / 2, y, z);
    if (i === 0) return;
    const a = (i - 1) * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Ombre de contact : un disque dégradé posé au sol sous la sculpture. */
function createContactTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 128);
  const context = canvas.getContext('2d');
  if (context) {
    const c = size / 2;
    const gradient = context.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

/**
 * Décor des grands écrans. Le cyclorama ne bouge pas et ne porte que des
 * dégradés : il est calculé à part, à demi-définition et en virgule flottante,
 * seulement quand sa lumière change. Chaque image se contente ensuite de le
 * recopier, tramé pour que les tons sombres ne fassent pas de bandes, et fondu
 * à gauche : la lumière du sol ne doit pas pâlir la colonne de lecture.
 */
export class Studio {
  readonly backdrop: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly rig = new LightRig(true, true);
  private readonly set = new Scene();
  private readonly cove: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly contact: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly shadow = createContactTexture();
  private readonly target: WebGLRenderTarget;
  private stale = true;
  private key = '';

  constructor(renderer: WebGLRenderer) {
    const float =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float');
    this.target = new WebGLRenderTarget(1, 1, {
      type: float ? HalfFloatType : UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
    this.cove = new Mesh(
      createCove(),
      new MeshStandardMaterial({
        color: '#20242d',
        roughness: 0.78,
        side: DoubleSide,
      })
    );
    this.cove.position.y = FLOOR_Y;
    this.cove.frustumCulled = false;
    this.contact = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        map: this.shadow,
        color: '#000000',
        transparent: true,
        depthWrite: false,
      })
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.set.background = new Color('#0a0c11');
    this.set.add(this.cove, this.contact, this.rig.group);
    this.backdrop = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: { map: { value: this.target.texture } },
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
        toneMapped: false,
        vertexShader: `varying vec2 at;
        void main(){at=uv;gl_Position=vec4(position.xy,1.,1.);}`,
        fragmentShader: `uniform sampler2D map;varying vec2 at;
        void main(){
          gl_FragColor=vec4(texture2D(map,at).rgb,1.);
          #include <colorspace_fragment>
          float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          gl_FragColor.rgb+=(grain-.5)/255.;
          float left=at.x<.2?.5*clamp((at.x-.04)/.16,0.,1.):mix(.5,1.,smoothstep(.2,.64,at.x));
          gl_FragColor*=left;
        }`,
      })
    );
    this.backdrop.renderOrder = -10;
    this.backdrop.frustumCulled = false;
  }

  resize(width: number, height: number): void {
    this.target.setSize(
      Math.ceil(width * BAKE_SCALE),
      Math.ceil(height * BAKE_SCALE)
    );
    this.stale = true;
  }

  /** Le contexte graphique a été recréé : l'image du décor est perdue. */
  invalidate(): void {
    this.stale = true;
  }

  /** Pose la sculpture sur le sol ; `strength` suit sa présence. */
  place(
    x: number,
    y: number,
    drop: number,
    strength: number,
    accent: Color
  ): void {
    // Un écart invisible ne vaut pas un nouveau calcul du décor.
    const key = [
      x.toFixed(3),
      (y + drop).toFixed(2),
      strength.toFixed(3),
      accent.getHexString(),
    ].join();
    if (key === this.key) return;
    this.key = key;
    this.stale = true;
    this.rig.aim(x, y, drop);
    this.rig.setAccent(accent);
    const spread = 7.6 * (0.32 + 0.68 * strength);
    this.contact.position.set(x, FLOOR_Y + 0.02, 0);
    this.contact.scale.set(spread, spread * 0.7, 1);
    this.contact.material.opacity = 0.46 * strength;
  }

  setTone(tone: string): void {
    this.rig.setTone(tone);
    this.stale = true;
  }

  /** Compile les matières du décor sans bloquer la page. */
  async compile(renderer: WebGLRenderer, camera: Camera): Promise<void> {
    const previous = renderer.getRenderTarget();
    // L'espace colorimétrique de la cible fait partie du programme.
    renderer.setRenderTarget(this.target);
    const set = renderer.compileAsync(this.set, camera);
    renderer.setRenderTarget(previous);
    await Promise.all([set, renderer.compileAsync(this.backdrop, camera)]);
  }

  /** Recalcule le décor s'il a changé. */
  bake(renderer: WebGLRenderer, camera: Camera): void {
    if (!this.stale) return;
    this.stale = false;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.set, camera);
    renderer.setRenderTarget(previous);
  }

  dispose(): void {
    this.backdrop.removeFromParent();
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.cove.geometry.dispose();
    this.cove.material.dispose();
    this.contact.geometry.dispose();
    this.contact.material.dispose();
    this.shadow.dispose();
    this.rig.dispose();
    this.target.dispose();
  }
}
