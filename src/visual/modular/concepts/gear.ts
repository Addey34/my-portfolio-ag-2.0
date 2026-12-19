/**
 * Denture d'une roue (PORT-3D-STACK-003), en cellules : rayon primitif, de tête
 * et de pied d'après le nombre de dents et le module. Deux roues engrènent
 * quand elles ont le même module ; l'entraxe est la somme des rayons primitifs.
 */
export interface GearRadii {
  pitch: number;
  tip: number;
  root: number;
}

export function gearRadii(teeth: number, module: number): GearRadii {
  const pitch = (teeth * module) / 2;
  return { pitch, tip: pitch + 0.8 * module, root: pitch - module };
}
