import packedModels from 'virtual:packed-models';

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
        const bytes = await new Response(
          response.body.pipeThrough(new DecompressionStream('gzip'))
        ).arrayBuffer();
        if (bytes.byteLength >= 12) {
          const header = new DataView(bytes);
          if (
            header.getUint32(0, true) === 0x46546c67 &&
            header.getUint32(4, true) === 2 &&
            header.getUint32(8, true) === bytes.byteLength
          )
            return bytes;
        }
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Modèle indisponible : ' + url);
  return response.arrayBuffer();
}
