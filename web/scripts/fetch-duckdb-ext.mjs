// Mirror the DuckDB extensions the site needs, so visitors load them from bigleagueu.com instead of
// extensions.duckdb.org. Not used right now (the engine and extension load from their public CDNs); run by hand with npm run fetch-ext.
// The version must match the DuckDB engine inside @duckdb/duckdb-wasm (see src/lib/duckdb-ext.json).
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const cfg = JSON.parse(await readFile(new URL('../src/lib/duckdb-ext.json', import.meta.url), 'utf8'));

for (const platform of ['wasm_mvp', 'wasm_eh']) {
  for (const name of cfg.extensions) {
    const rel = `${cfg.version}/${platform}/${name}.duckdb_extension.wasm`;
    const out = `public/duckdb-ext/${rel}`;
    try {
      if ((await stat(out)).size > 0) continue;
    } catch { /* not downloaded yet */ }
    const res = await fetch(`https://extensions.duckdb.org/${rel}`);
    if (!res.ok) throw new Error(`Could not download ${rel}: HTTP ${res.status}`);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, Buffer.from(await res.arrayBuffer()));
    console.log(`Downloaded DuckDB extension ${rel}`);
  }
}
