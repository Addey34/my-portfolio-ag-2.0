import packedModels from 'virtual:packed-models';

function isGlb(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 12) return false;
  const header = new DataView(bytes);
  return (
    header.getUint32(0, true) === 0x46546c67 &&
    header.getUint32(4, true) === 2 &&
    header.getUint32(8, true) === bytes.byteLength
  );
}

/** La décompression native restitue exactement le GLB lu par le chargeur Three.js. */
export async function readModel(
  url: string,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  const packed = packedModels[url];
  if (packed && typeof DecompressionStream !== 'undefined') {
    try {
      const response = await fetch(packed, { signal });
      if (response.ok && response.body) {
        let stream = response.body;
        if (response.headers.get('Content-Encoding')) {
          // Fetch a déjà retiré l'encodage HTTP. Le corps peut encore être un gzip applicatif.
          const decoded = await response.arrayBuffer();
          if (isGlb(decoded)) return decoded;
          stream = new Blob([decoded]).stream();
        }
        const bytes = await new Response(
          stream.pipeThrough(new DecompressionStream('gzip'))
        ).arrayBuffer();
        if (isGlb(bytes)) return bytes;
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Modèle indisponible : ' + url);
  return response.arrayBuffer();
}
