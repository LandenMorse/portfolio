// Shrinks Blender's raw exports (blender/out) into what the site ships (public/models).
import { readdir, stat, mkdir } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions([...KHRONOS_EXTENSIONS, EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const src = 'blender/out', out = 'public/models';
await mkdir(out, { recursive: true });

await Promise.all((await readdir(src)).filter((f) => f.endsWith('.glb')).map(async (f) => {
  const doc = await io.read(`${src}/${f}`);
  await doc.transform(
    dedup(), prune(), weld(),
    reorder({ encoder: MeshoptEncoder }),
    // Positions stay unquantized: quantizing them rewrites node transforms and
    // would move the pivots that fins, lids and printer parts animate around.
    quantize({ pattern: /^(NORMAL|COLOR|TEXCOORD)/, quantizeColor: 8, quantizeNormal: 8 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(`${out}/${f}`, doc);
  const kb = async (p) => ((await stat(p)).size / 1024).toFixed(0);
  console.log(f.padEnd(18), await kb(`${src}/${f}`), '->', await kb(`${out}/${f}`), 'KB');
}));
