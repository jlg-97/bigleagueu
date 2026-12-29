// Brotli-compress big .wasm files in place before upload. CloudFront only compresses files up to 10 MB,
// and the DuckDB engine is about 36 MB, so it is stored pre-compressed (about 5.5 MB) and served with
// Content-Encoding: br, which every browser that runs WebAssembly accepts over https.
// Usage: node web/scripts/compress.mjs file1.wasm file2.wasm ...
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';

for (const file of process.argv.slice(2)) {
  const raw = readFileSync(file);
  const out = brotliCompressSync(raw, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length },
  });
  writeFileSync(file, out);
  console.log(`${file}: ${(raw.length / 1e6).toFixed(1)} MB -> ${(out.length / 1e6).toFixed(1)} MB`);
}
