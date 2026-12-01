import studioAtlas from '@/assets/studio-cubeuv.bin?url';

/** Comparer le transfert optionnel avec la génération locale mesurée à froid. */
export function studioTransferFits(
  entry?: Pick<PerformanceResourceTiming, 'transferSize' | 'duration'>
): boolean {
  if (!entry || entry.transferSize < 4096) return true;
  return (entry.duration * 226430) / entry.transferSize <= 330;
}

/** Atlas CubeUV RGBA16F produit par le studio Three.js de la scène, déjà filtré. */
export async function readStudioReflection(
  signal: AbortSignal
): Promise<Uint16Array | undefined> {
  if (typeof DecompressionStream === 'undefined') return;
  try {
    const response = await fetch(studioAtlas, { signal, priority: 'low' });
    if (!response.ok || !response.body) return;
    const bytes = await new Response(
      response.body.pipeThrough(new DecompressionStream('gzip'))
    ).arrayBuffer();
    if (bytes.byteLength === 384 * 512 * 8) return new Uint16Array(bytes);
  } catch {
    // Le générateur procédural prend le relais si le fichier est indisponible.
  }
}
