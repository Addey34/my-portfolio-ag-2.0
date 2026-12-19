import { expect, test, type Page } from '@playwright/test';

/**
 * PORT-3D-GROUNDING-001/002 — le totem de Sélection, la table d'échelle de Galaxy, la salle des règles de Ludora
 * et le moteur de projections de MagNotes reposent sur le sol du studio (cyclorama) : l'arête la plus basse de la matière visible n'est jamais sous le plan, et ne
 * flotte pas au-delà du jeu voulu. Hors studio (profil éditorial, dont la tablette paysage 1024 × 768), il n'y a
 * pas de sol : le correctif ne s'applique pas et la mise en page de la matière reste lisible.
 */
const url = (seed: number): string =>
  `/?parcours=horloge&stack=modulaire&heure=10:09:30&seed=${seed}`;

/** Jeu voulu entre l'arête basse et le plan du sol (unités monde), et sa tolérance de mesure. */
const GAP = 0.16;
const TOL = 0.03;
/**
 * Flottement admis pour Sélection : son enveloppe est l'union des trois bras (le relèvement ne dépend pas du survol),
 * donc le totem au repos peut flotter de 0,06 monde à la pose neutre et de 0,16 aux inclinaisons extrêmes du pointeur.
 */
const FLOAT_SEL = 0.12;
const FLOAT_SEL_CORNER = 0.22;

async function boot(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await page.addStyleTag({
    content:
      'html,body{scroll-snap-type:none!important;scroll-behavior:auto!important}',
  });
  await expect(page.locator('#world-3d')).toHaveCount(1);
  await page.waitForFunction(() => Boolean(window.__fondation?.hero?.ground));
}

async function scrollToChapter(page: Page, id: string): Promise<void> {
  await page.evaluate(async (chapter) => {
    const node = document.getElementById(chapter);
    if (!node) throw new Error(`chapitre introuvable : ${chapter}`);
    const aim = (): number => node.getBoundingClientRect().top + scrollY;
    const from = scrollY;
    const first = aim();
    for (let i = 1; i <= 12; i += 1) {
      window.scrollTo({
        top: from + ((first - from) * i) / 12,
        behavior: 'instant',
      });
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    for (let pass = 0; pass < 6 && Math.abs(aim() - scrollY) > 4; pass += 1) {
      window.scrollTo({ top: aim(), behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }, id);
}

const attr = (page: Page, name: string): Promise<boolean> =>
  page.evaluate((n) => document.documentElement.hasAttribute(n), name);

interface Ground {
  /** Plan du sol (monde), null hors studio. */
  floor: number | null;
  /** Hauteur monde de l'arête la plus basse de la matière visible ; null si rien n'est visible. */
  low: number | null;
  lift: number;
  /** Hauteur monde du pivot de la matière. */
  pivotY: number;
}

/**
 * Mesure indépendante du correctif : les matrices monde de chaque instance visible (`InstancedMesh`), sommet le
 * plus bas de chaque boîte orientée. Aucun accès au calcul d'enveloppe du directeur.
 */
async function measure(page: Page): Promise<Ground> {
  return page.evaluate(() => {
    interface MeshLike {
      isInstancedMesh?: boolean;
      count: number;
      visible: boolean;
      parent: MeshLike | null;
      matrixWorld: { elements: ArrayLike<number> };
      instanceMatrix: { array: ArrayLike<number> };
    }
    interface AnchorLike {
      position: { y: number };
      updateMatrixWorld(force: boolean): void;
      traverse(callback: (object: MeshLike) => void): void;
    }
    const diag = window.__fondation;
    const hero = diag?.hero;
    if (!diag || !hero?.ground) throw new Error('diagnostic indisponible');
    const anchor = (hero as unknown as { anchor: AnchorLike }).anchor;
    anchor.updateMatrixWorld(true);
    let low = Infinity;
    anchor.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      for (let n: MeshLike | null = mesh; n; n = n.parent)
        if (!n.visible) return;
      const mw = mesh.matrixWorld.elements;
      const arr = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count; i += 1) {
        const o = i * 16;
        const side = [0, 4, 8].map((c) =>
          Math.hypot(arr[o + c], arr[o + c + 1], arr[o + c + 2])
        );
        if (side.every((s) => s < 0.004)) continue;
        // Ligne y du produit matrixWorld × instance : y = Σ_k mw[k*4+1] × inst[j*4+k].
        const row = (j: number): number =>
          mw[1] * arr[o + j * 4] +
          mw[5] * arr[o + j * 4 + 1] +
          mw[9] * arr[o + j * 4 + 2] +
          (j === 3 ? mw[13] : 0);
        const reach =
          0.5 * (Math.abs(row(0)) + Math.abs(row(1)) + Math.abs(row(2)));
        const lowest = row(3) - reach;
        if (lowest < low) low = lowest;
      }
    });
    const ground = hero.ground();
    return {
      floor: diag.floor ? diag.floor() : null,
      low: Number.isFinite(low) ? low : null,
      lift: ground.lift,
      pivotY: anchor.position.y,
    };
  });
}

/** Jeu mesuré entre l'arête la plus basse et le sol, ou null hors studio / sans matière. */
const clearance = (g: Ground): number | null =>
  g.floor === null || g.low === null ? null : g.low - g.floor;

test.describe('studio (bureau) : la matière repose sur le sol', () => {
  test.beforeEach(({ page: _page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'le sol n’existe que dans le profil studio (≥ 1200 px)'
    );
  });

  for (const seed of [0, 1, 3]) {
    test(`Ludora (graine ${seed}) : au contact du sol, ni enfoncée ni en lévitation`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await boot(page, url(seed));
      await scrollToChapter(page, 'ludora');
      await expect
        .poll(() => attr(page, 'data-lud-formed'), { timeout: 20_000 })
        .toBe(true);
      await page.waitForTimeout(1200);
      const g = await measure(page);
      expect(g.floor).not.toBeNull();
      expect(Math.abs((g.floor ?? 0) + 3.15)).toBeLessThan(0.03);
      const c = clearance(g);
      expect(c).not.toBeNull();
      expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
      expect(c ?? 9).toBeLessThanOrEqual(GAP + TOL);
      expect(g.lift).toBeGreaterThan(0.3);
      expect(errors).toEqual([]);
    });
  }

  test('MagNotes : les trois projections et leur cycle restent au contact du sol', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(0));
    await scrollToChapter(page, 'magnotes');
    await expect
      .poll(() => attr(page, 'data-mag-formed'), { timeout: 20_000 })
      .toBe(true);
    // Trois projections figées, puis le cycle de 24 s laissé libre (échantillonné).
    for (const proj of [0, 1, 2]) {
      await page.evaluate((p) => {
        window.__fondation?.hero?.selection?.({
          exit: 1,
          leave: 1,
          depart: 1,
          dep2: 1,
          dep3: 0,
          proj: p,
        });
      }, proj);
      await page.waitForTimeout(1800);
      const c = clearance(await measure(page));
      expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
      expect(c ?? 9).toBeLessThanOrEqual(GAP + TOL);
    }
    await page.evaluate(() => window.__fondation?.hero?.selection?.(null));
    await page.waitForTimeout(600);
    const seen: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const c = clearance(await measure(page));
      if (c !== null) seen.push(c);
      await page.waitForTimeout(900);
    }
    expect(seen.length).toBeGreaterThan(8);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(GAP - TOL);
    expect(errors).toEqual([]);
  });

  test('AIGen : l’atelier de calcul repose sur le sol, pointeur aux quatre coins et cycle échantillonné', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(0));
    await scrollToChapter(page, 'imagegeneratorlocal');
    await expect
      .poll(() => attr(page, 'data-aigen-formed'), { timeout: 20_000 })
      .toBe(true);
    await page.waitForTimeout(1500);
    const rest = await measure(page);
    expect(clearance(rest) ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
    expect(clearance(rest) ?? 9).toBeLessThanOrEqual(GAP + TOL);
    expect(rest.lift).toBeGreaterThan(0.3);
    const size = page.viewportSize() ?? { width: 1280, height: 720 };
    for (const [x, y] of [
      [size.width / 2, size.height / 2],
      [2, 2],
      [size.width - 2, 2],
      [2, size.height - 2],
      [size.width - 2, size.height - 2],
    ]) {
      await page.mouse.move(x, y, { steps: 6 });
      await page.waitForTimeout(900);
      // Le cycle de la chaîne (18 s) est échantillonné : jeton, relief en vol, relief composé.
      for (let i = 0; i < 3; i += 1) {
        const c = clearance(await measure(page));
        expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
        expect(c ?? 9).toBeLessThanOrEqual(GAP + TOL);
        await page.waitForTimeout(2300);
      }
    }
    expect(errors).toEqual([]);
  });

  test('Sélection : le totem repose sur le sol, sans bond au survol d’un bras', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(0));
    await scrollToChapter(page, 'projects-intro');
    await expect
      .poll(() => attr(page, 'data-sel-formed'), { timeout: 20_000 })
      .toBe(true);
    await page.waitForTimeout(1200);
    const rest = await measure(page);
    const c = clearance(rest);
    expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
    expect(c ?? 9).toBeLessThanOrEqual(GAP + FLOAT_SEL);
    expect(rest.lift).toBeGreaterThan(0.1);
    // Survol de chaque bras : le relèvement ne dépend pas de la mise en avant, le pivot ne bouge pas.
    for (const project of [0, 1, 2]) {
      await page.evaluate((k) => {
        window.__fondation?.hero?.selection?.({
          exit: 1,
          leave: 0,
          focus: 1,
          project: k,
        });
      }, project);
      await page.waitForTimeout(900);
      const g = await measure(page);
      expect(clearance(g) ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
      expect(Math.abs(g.pivotY - rest.pivotY)).toBeLessThan(0.1);
    }
    await page.evaluate(() => window.__fondation?.hero?.selection?.(null));
    expect(errors).toEqual([]);
  });

  test('Galaxy : la table d’échelle repose sur le sol pour les deux échelles de l’observatoire', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(0));
    await scrollToChapter(page, 'galaxy');
    await expect
      .poll(() => attr(page, 'data-gal-formed'), { timeout: 20_000 })
      .toBe(true);
    await page.waitForTimeout(1200);
    const rest = await measure(page);
    const c = clearance(rest);
    expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
    expect(c ?? 9).toBeLessThanOrEqual(GAP + TOL);
    expect(rest.lift).toBeGreaterThan(0.5);
    // Les deux échelles de l'observatoire (rayons comprimés, puis proportionnels) : même contact.
    for (const radii of [
      [0.03, 0.17, 1],
      [0.43, 0.65, 1],
    ]) {
      await page.evaluate((r) => {
        window.__fondation?.hero?.selection?.({
          exit: 1,
          leave: 1,
          depart: 0,
          dep2: 0,
          dep3: 0,
          radii: r,
        });
      }, radii);
      await page.waitForTimeout(1500);
      const g = await measure(page);
      expect(clearance(g) ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
      expect(clearance(g) ?? 9).toBeLessThanOrEqual(GAP + TOL);
    }
    await page.evaluate(() => window.__fondation?.hero?.selection?.(null));
    expect(errors).toEqual([]);
  });

  test('le pointeur aux quatre coins ne fait pas rentrer la matière dans le sol (cinq chapitres)', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await boot(page, url(0));
    const size = page.viewportSize() ?? { width: 1280, height: 720 };
    const formed: Record<string, string> = {
      'projects-intro': 'data-sel-formed',
      galaxy: 'data-gal-formed',
      ludora: 'data-lud-formed',
      magnotes: 'data-mag-formed',
      imagegeneratorlocal: 'data-aigen-formed',
    };
    for (const chapter of Object.keys(formed)) {
      await scrollToChapter(page, chapter);
      await expect
        .poll(() => attr(page, formed[chapter]), { timeout: 20_000 })
        .toBe(true);
      for (const [x, y] of [
        [2, 2],
        [size.width - 2, 2],
        [2, size.height - 2],
        [size.width - 2, size.height - 2],
      ]) {
        await page.mouse.move(x, y, { steps: 6 });
        await page.waitForTimeout(900);
        const c = clearance(await measure(page));
        expect(c ?? -9).toBeGreaterThanOrEqual(GAP - TOL);
        expect(c ?? 9).toBeLessThanOrEqual(
          GAP + (chapter === 'projects-intro' ? FLOAT_SEL_CORNER : TOL)
        );
      }
    }
  });

  test('raccords Sélection → Galaxy → Ludora : jamais sous le sol, pivot continu, retour identique', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await boot(page, url(0));
    await scrollToChapter(page, 'projects-intro');
    await expect
      .poll(() => attr(page, 'data-sel-formed'), { timeout: 20_000 })
      .toBe(true);
    const pose = async (
      leave: number,
      depart: number,
      exit = 1
    ): Promise<Ground> => {
      await page.evaluate(
        ([e, l, d]) => {
          window.__fondation?.hero?.selection?.({
            exit: e,
            leave: l,
            depart: d,
            dep2: 0,
            dep3: 0,
          });
        },
        [exit, leave, depart]
      );
      await page.waitForTimeout(260);
      return measure(page);
    };
    const path: [number, number][] = [];
    // Départ de Sélection vers Galaxy (les pièces en vol traversent le plan : tolérance de vol), puis vers Ludora.
    for (let i = 0; i <= 10; i += 1) path.push([i / 10, 0]);
    for (let i = 1; i <= 10; i += 1) path.push([1, i / 10]);
    const forward: Ground[] = [];
    for (const [l, d] of path) {
      const g = await pose(l, d);
      forward.push(g);
      // La traversée du plan par une pièce isolée en plein vol reste bornée à 0,1 ; au repos de chaque chapitre : le jeu voulu.
      if (g.floor !== null && g.low !== null)
        expect(g.low).toBeGreaterThanOrEqual(g.floor - 0.1);
      if ((l === 0 || l === 1) && d === 0 && g.floor !== null && g.low !== null)
        expect(g.low - g.floor).toBeGreaterThanOrEqual(GAP - TOL);
    }
    for (let i = 1; i < forward.length; i += 1)
      expect(Math.abs(forward[i].pivotY - forward[i - 1].pivotY)).toBeLessThan(
        0.2
      );
    for (const index of [path.length - 1, 15, 10, 5, 0]) {
      const [l, d] = path[index];
      const again = await pose(l, d);
      expect(Math.abs(again.pivotY - forward[index].pivotY)).toBeLessThan(0.1);
    }
    await page.evaluate(() => window.__fondation?.hero?.selection?.(null));
  });

  test('raccords Ludora → MagNotes → AIGen → SiteGuardian → Contact : jamais sous le sol, pivot continu, retour identique', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await boot(page, url(0));
    await scrollToChapter(page, 'ludora');
    await expect
      .poll(() => attr(page, 'data-lud-formed'), { timeout: 20_000 })
      .toBe(true);
    const pose = async (
      depart: number,
      dep2: number,
      dep3: number,
      dep4 = 0,
      dep5 = 0
    ): Promise<Ground> => {
      await page.evaluate(
        ([a, b, c, d, e]) => {
          window.__fondation?.hero?.selection?.({
            exit: 1,
            leave: 1,
            depart: a,
            dep2: b,
            dep3: c,
            dep4: d,
            dep5: e,
            proj: 0,
          });
        },
        [depart, dep2, dep3, dep4, dep5]
      );
      await page.waitForTimeout(260);
      return measure(page);
    };
    const path: [number, number, number, number, number][] = [];
    // Dernier tiers du départ de Galaxy (déjà posé sur la salle), puis MagNotes, AIGen, SiteGuardian, enfin son vol vers le monogramme de Contact (posé à dep5 = 1).
    for (let i = 0; i <= 6; i += 1)
      path.push([0.7 + (0.3 * i) / 6, 0, 0, 0, 0]);
    for (let i = 1; i <= 12; i += 1) path.push([1, i / 12, 0, 0, 0]);
    for (let i = 1; i <= 12; i += 1) path.push([1, 1, i / 12, 0, 0]);
    for (let i = 1; i <= 12; i += 1) path.push([1, 1, 1, i / 12, 0]);
    for (let i = 1; i <= 8; i += 1) path.push([1, 1, 1, 1, i / 8]);
    const forward: Ground[] = [];
    for (const [a, b, c, d, e] of path) {
      const g = await pose(a, b, c, d, e);
      forward.push(g);
      if (g.floor !== null && g.low !== null)
        expect(g.low).toBeGreaterThanOrEqual(g.floor - 0.02);
    }
    // Vol SiteGuardian → Contact inclus : la lettre, basse et large, garde un pivot continu (pas maximal mesuré 0,187 ;
    // 0,289 pour Contact 003, dont la borne avait dû être élargie à 0,32). Une seule borne, 0,2, pour tous les raccords.
    for (let i = 1; i < forward.length; i += 1)
      expect(Math.abs(forward[i].pivotY - forward[i - 1].pivotY)).toBeLessThan(
        0.2
      );
    // Retour : mêmes états, mêmes hauteurs à 0,1 près (aucune mémoire).
    for (const index of [path.length - 1, 42, 30, 18, 6, 0]) {
      const [a, b, c, d, e] = path[index];
      const again = await pose(a, b, c, d, e);
      // Le pivot suit le léger balancement de la vue (±0,045 rad, ≈ 0,06 monde) : la hauteur ne dépend que de l'état.
      expect(Math.abs(again.pivotY - forward[index].pivotY)).toBeLessThan(0.1);
    }
    await page.evaluate(() => window.__fondation?.hero?.selection?.(null));
  });
});

test.describe('hors studio : pas de sol, pas de relèvement', () => {
  for (const chapter of [
    'projects-intro',
    'galaxy',
    'ludora',
    'magnotes',
    'imagegeneratorlocal',
  ]) {
    test(`${chapter} : le correctif d’ancrage ne s’applique pas au profil éditorial`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name === 'desktop-chromium',
        'profil studio couvert plus haut'
      );
      test.setTimeout(120_000);
      await boot(page, url(0));
      await scrollToChapter(page, chapter);
      await page.waitForTimeout(1500);
      const g = await measure(page);
      expect(g.floor).toBeNull();
      expect(g.lift).toBe(0);
      expect(
        await page.evaluate(() =>
          document.documentElement.hasAttribute('data-editorial')
        )
      ).toBe(true);
    });
  }
});

test.describe('tablette paysage 1024 × 768', () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  test.beforeEach(({ page: _page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'cadre propre à cette couverture (moteur Chromium)'
    );
  });

  const chapters = [
    ['projects-intro', 'data-sel-formed'],
    ['galaxy', 'data-gal-formed'],
    ['ludora', 'data-lud-formed'],
    ['magnotes', 'data-mag-formed'],
    ['imagegeneratorlocal', 'data-aigen-formed'],
  ] as const;

  for (const [chapter, formed] of chapters) {
    test(`${chapter} : colonne visible, sans chevauchement ni débordement, sans sol`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await boot(page, url(0));
      await scrollToChapter(page, chapter);
      await expect
        .poll(() => attr(page, formed), { timeout: 20_000 })
        .toBe(true);
      // La scène n'est dessinée qu'une fois prête : on attend le premier rendu avec de la matière.
      await expect
        .poll(
          () => page.evaluate(() => window.__fondation?.stats?.()?.calls ?? 0),
          { timeout: 30_000 }
        )
        .toBeGreaterThan(0);
      await page.waitForTimeout(1500);

      const state = await page.evaluate(
        ([id]) => {
          const hero = window.__fondation?.hero;
          const section = document.getElementById(id);
          if (!hero?.box || !section)
            throw new Error('diagnostic indisponible');
          const texts = [
            ...section.querySelectorAll<HTMLElement>(
              '.chapter__index, .chapter__name, .chapter__thesis, .chapter__tagline, .inspection-launch, .chapter__exhibit, .study__head, .study__summary, .study__highlight'
            ),
          ]
            .map((node) => node.getBoundingClientRect())
            .filter(
              (r) =>
                r.width > 0 &&
                r.height > 0 &&
                r.bottom > 0 &&
                r.top < innerHeight
            )
            .map((r) => [r.left, r.right, r.top, r.bottom]);
          return {
            box: hero.box(),
            texts,
            editorial: document.documentElement.hasAttribute('data-editorial'),
            floor: window.__fondation?.floor?.() ?? null,
            lift: hero.ground?.().lift ?? -1,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        },
        [chapter]
      );
      expect(state.editorial).toBe(true);
      expect(state.floor).toBeNull();
      expect(state.lift).toBe(0);
      expect(state.overflow).toBeLessThanOrEqual(1);
      const { box } = state;
      // La colonne de la matière est dans le cadre, d'une taille lisible.
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(1024);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(768);
      expect(box.right - box.left).toBeGreaterThan(200);
      // Aucun bloc de texte du chapitre ne recouvre la colonne.
      for (const [left, right, top, bottom] of state.texts) {
        const overlaps =
          left < box.right &&
          right > box.left &&
          top < box.bottom &&
          bottom > box.top;
        expect(
          overlaps,
          `texte [${left}, ${right}] × [${top}, ${bottom}]`
        ).toBe(false);
      }
      // La matière est réellement dessinée dans cette colonne (pas de rectangle vide).
      const shot = await page.screenshot({
        clip: {
          x: Math.max(0, box.left),
          y: Math.max(0, box.top),
          width: Math.min(1024, box.right) - Math.max(0, box.left),
          height: Math.min(768, box.bottom) - Math.max(0, box.top),
        },
      });
      const lit = await page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('contexte 2D indisponible');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        ).data;
        let count = 0;
        for (let i = 0; i < pixels.length; i += 4)
          if (
            0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2] >
            48
          )
            count += 1;
        return count / (pixels.length / 4);
      }, shot.toString('base64'));
      test.info().annotations.push({
        type: 'pixels éclairés',
        description: lit.toFixed(3),
      });
      expect(lit).toBeGreaterThan(0.02);
      expect(errors).toEqual([]);
    });
  }
});
