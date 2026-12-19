import type { ActionTune } from './constructeur';

/** GÉNÉRÉ par diag/assemblage.diag.test.ts puis diag/reparation.diag.test.ts — réglages de gestes par variante. */
export const TUNES: Readonly<
  Record<string, Readonly<Record<string, ActionTune>>>
> = {
  web: {
    '0:1': {
      route: { ga: 0.5, lift: 1.2, frac: 0.15, len: 1.6 },
      lift: [0.6, 1.2, 0.5],
      pre: [1.5, 1.8, 0.8],
      grip: { m: 2, lat: 0 },
    },
    '1:0': {
      route: { ga: 0.3, lift: 3.6, frac: 0.15, len: 1.6 },
      lift: [-3, 1.4, 0.5],
      pre: [1.5, 1.8, 0.8],
    },
    '2:1': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15, len: 3.2 },
      pre: [0, 1.5, 0],
    },
    '3:0': {
      route: { ga: 0.5, lift: 3.6, frac: 0.15, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
    },
    '4:0': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15, len: 3.2 },
      lift: [0, 3.2, 0],
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 2, lat: -3 },
    },
    '5:1': {
      route: { ga: 0.3, lift: 3.6, frac: 0.15 },
      lift: [3, 1.4, 0.5],
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 0, lat: 3 },
    },
    '6:0': {
      route: { ga: 0.5, lift: 1.2, frac: 0.15, len: 1.6 },
      lift: [0, 2, -1],
    },
  },
  fullstack: {
    '0:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      pre: [0, 1.5, 1.5],
      grip: { m: 1, lat: 0 },
    },
    '1:1': {
      route: { ga: 0.5, lift: 3.6, frac: 0.15, len: 3.2 },
      pre: [0, 3, 1],
      grip: { m: 7, lat: 0 },
    },
    '2:0': { route: { ga: 0.5, lift: 2.4, frac: 0.15, len: 3.2 } },
    '3:1': {
      route: { ga: 0.5, lift: 1.2, frac: 0.5, len: 3.2 },
      pre: [0, 1.5, 0],
    },
    '4:0': {
      route: { ga: 0.5, lift: 2.4, frac: 0.15 },
      lift: [-3, 1.4, 0.5],
      pre: [0, 2.5, 0],
      grip: { m: 1, lat: -1.5 },
    },
  },
  backend: {
    '0:0': {
      route: { ga: 0.5, lift: 1.2, frac: 0.15 },
      grip: { m: 2, lat: -1.5 },
    },
    '1:1': {
      route: { ga: 0.5, lift: 2.4, frac: 0.15 },
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 4, lat: 0 },
    },
    '2:0': { route: { ga: 0.12, lift: 1.2, frac: 0.15 }, lift: [0, 2, -1] },
    '2:1': { route: { ga: 0.5, lift: 0, frac: 0.5 }, lift: [0, 0.8, 0] },
    '3:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      grip: { m: 0, lat: 0 },
    },
    '3:1': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 1.6 },
      lift: [3, 1.4, 0.5],
      grip: { m: 0, lat: 1.5 },
    },
    '4:0': {
      route: { ga: 0.3, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [0, 3, 1],
      grip: { m: 0, lat: 0 },
    },
    '4:1': {
      route: { ga: 0.12, lift: 1.2, frac: 0.5, len: 3.2 },
      lift: [0.6, 1.2, 0.5],
      grip: { m: 0, lat: 3 },
    },
    '5:0': {
      lift: [-0.6, 1.2, 0.5],
      pre: [0, 3, 1],
      route: { ga: 0.3, lift: 1.2, frac: 0.15 },
    },
    '5:1': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 3.2 },
      lift: [0, 2, -1],
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 1.5 },
    },
    '6:0': {
      route: { ga: 0.3, lift: 0, frac: 0.5 },
      pre: [0, 3, 1],
      grip: { m: 0, lat: -0.45 },
    },
    '6:1': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 1.6 },
      grip: { m: 0, lat: 1.5 },
    },
    '7:0': {
      route: { ga: 0.3, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [0, 1.5, 1.5],
      grip: { m: 0, lat: -1.5 },
    },
    '7:1': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 1.6 },
      lift: [0, 1.2, 0.5],
    },
  },
  experience: {
    '0:0': {
      route: { ga: 0.5, lift: 3.6, frac: 0.5, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 0 },
    },
    '1:1': {
      route: { ga: 0.3, lift: 2.4, frac: 0.15, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 3 },
    },
    '2:0': {
      route: { ga: 0.3, lift: 1.2, frac: 0.15, len: 3.2 },
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 0, lat: 0 },
    },
    '3:1': {
      route: { ga: 0.5, lift: 0, frac: 0.5, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 4, lat: 1.5 },
    },
    '4:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 1.6 },
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 2, lat: -3 },
    },
  },
  'web-compact': {
    '0:1': { route: { ga: 0.5, lift: 1.2, frac: 0.15 }, pre: [-1.5, 1.8, 0.8] },
    '1:0': {
      route: { ga: 0.12, lift: 2.4, frac: 0.15, len: 3.2 },
      lift: [1.5, 2.4, 1],
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 1.5 },
    },
    '2:1': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15, len: 3.2 },
      lift: [0, 2, -1],
      pre: [0, 1.5, 0],
      grip: { m: 0, lat: -1.5 },
    },
    '3:0': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15 },
      lift: [1.5, 2.4, 1],
      pre: [0, 1.5, 0],
      grip: { m: 0, lat: -3 },
    },
    '4:0': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15, len: 3.2 },
      grip: { m: 2, lat: -3 },
      lift: [-1.5, 2, 1.5],
    },
    '5:1': {
      route: { ga: 0.12, lift: 2.4, frac: 0.15, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
    },
    '6:0': {
      route: { ga: 0.3, lift: 2.4, frac: 0.15 },
      lift: [0, 2, -1],
      pre: [0, 1.5, 1.5],
      grip: { m: 3, lat: -1.5 },
    },
  },
  'fullstack-compact': {
    '0:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      pre: [0, 1.5, 1.5],
      grip: { m: 1, lat: 0 },
    },
    '1:1': {
      route: { ga: 0.12, lift: 3.6, frac: 0.15, len: 3.2 },
      pre: [0, 1.5, 0],
      grip: { m: 1, lat: 3 },
    },
    '2:0': { route: { ga: 0.5, lift: 2.4, frac: 0.15, len: 3.2 } },
    '3:1': {
      route: { ga: 0.5, lift: 2.4, frac: 0.15, len: 3.2 },
      pre: [0, 2.5, 0],
    },
    '4:0': {
      route: { ga: 0.5, lift: 1.2, frac: 0.15, len: 1.6 },
      lift: [-0.6, 1.2, 0.5],
      pre: [0, 3, 1],
      grip: { m: 2, lat: -1.5 },
    },
  },
  'backend-compact': {
    '0:0': {
      route: { ga: 0.5, lift: 1.2, frac: 0.15, len: 1.6 },
      grip: { m: 2, lat: 0 },
    },
    '1:1': {
      route: { ga: 0.5, lift: 2.4, frac: 0.5 },
      pre: [0, 1.5, 1.5],
      grip: { m: 3, lat: 0.45 },
      lift: [0, 3.2, 0],
    },
    '2:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [0, 2.5, 0],
      grip: { m: 0, lat: 0 },
    },
    '2:1': {
      route: { ga: 0.12, lift: 1.2, frac: 0.15, len: 3.2 },
      lift: [-1.5, 2.4, 1],
      grip: { m: 0, lat: 3 },
    },
    '3:0': {
      route: { ga: 0.3, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: -1.5 },
    },
    '3:1': {
      route: { ga: 0.12, lift: 2.4, frac: 0.5, len: 1.6 },
      grip: { m: 0, lat: 1.5 },
    },
    '4:0': { route: { ga: 0.12, lift: 0, frac: 0.5 }, pre: [1.5, 1.8, 0.8] },
    '4:1': {
      route: { ga: 0.12, lift: 1.2, frac: 0.15, len: 1.6 },
      grip: { m: 0, lat: 3 },
      pre: [0, 2.5, 0],
    },
    '5:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 0 },
    },
    '5:1': { route: { ga: 0.5, lift: 0, frac: 0.5 }, lift: [0, 2, -1] },
    '6:0': {
      route: { ga: 0.3, lift: 0, frac: 0.5 },
      lift: [0, 2, -1],
      pre: [0, 3, 1],
      grip: { m: 0, lat: -3 },
    },
    '6:1': { pre: [1.5, 1.8, 0.8], grip: { m: 0, lat: 0 } },
    '7:0': {
      route: { ga: 0.12, lift: 0, frac: 0.5 },
      lift: [-3, 1.4, 0.5],
      pre: [0, 2.5, 0],
    },
    '7:1': {
      route: { ga: 0.12, lift: 0, frac: 0.5, len: 1.6 },
      lift: [0, 2, -1],
    },
  },
  'experience-compact': {
    '0:0': {
      route: { ga: 0.5, lift: 3.6, frac: 0.5, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 0 },
    },
    '1:1': {
      route: { ga: 0.3, lift: 2.4, frac: 0.15, len: 3.2 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 0, lat: 3 },
    },
    '2:0': {
      route: { ga: 0.3, lift: 3.6, frac: 0.15, len: 1.6 },
      pre: [-1.5, 1.8, 0.8],
    },
    '3:1': {
      route: { ga: 0.5, lift: 2.4, frac: 0.5, len: 1.6 },
      pre: [1.5, 1.8, 0.8],
      grip: { m: 4, lat: 1.5 },
      lift: [0, 3.2, 0],
    },
    '4:0': {
      route: { ga: 0.12, lift: 0, frac: 0.15 },
      lift: [-3, 1.4, 0.5],
      pre: [-1.5, 1.8, 0.8],
      grip: { m: 2, lat: -3 },
    },
  },
};
