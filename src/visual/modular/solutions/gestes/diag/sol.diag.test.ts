import { it } from 'vitest';
import { clearanceAboveFloor } from '../../diag/mecanique';
import { ringBoxes, homeBoxes } from '../contexte';
import { WEB_COMPACT } from '../scenes';

// Dégagement de la couronne au sol du studio dans le cadre étroit : DIAG=1 npx vitest run <ce fichier> --silent=false
it.skipIf(!process.env.DIAG)('sol portrait', () => {
  for (const shiftY of [-1.3, -1.1, -0.9, -0.7, -0.5]) {
    const sc = { ...WEB_COMPACT, shiftY };
    const floor = {
      centreY: 0,
      extentH: sc.extent.h,
      scale: 1.22,
      pitch: sc.view.pitch + 0.06,
    };
    let minRing = 1e9;
    for (const b of ringBoxes(shiftY))
      minRing = Math.min(minRing, clearanceAboveFloor(b, floor));
    let top = -1e9,
      bot = 1e9;
    for (const side of [0, 1] as const)
      for (const b of homeBoxes(sc, side)) {
        for (let a = 0; a < 3; a += 1) {
          /* y only */
        }
        const r =
          Math.abs(b.u[0][1]) * b.h[0] +
          Math.abs(b.u[1][1]) * b.h[1] +
          Math.abs(b.u[2][1]) * b.h[2];
        top = Math.max(top, b.c[1] + r);
        bot = Math.min(bot, b.c[1] - r);
      }
    console.log(
      `SOL shiftY ${shiftY}: dégagement couronne ${minRing.toFixed(2)}, bras au poste y ${bot.toFixed(2)}..${top.toFixed(2)} (demi-cadre ${sc.extent.h / 2})`
    );
  }
});
