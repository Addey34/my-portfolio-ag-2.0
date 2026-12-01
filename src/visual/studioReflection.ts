import studioAtlas from '@/assets/studio-cubeuv.bin?url';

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
