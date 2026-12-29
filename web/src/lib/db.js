// Loads the site's Parquet files into DuckDB running in the browser (DuckDB-WASM).
// Everything is served from bigleagueu.com: the engine files are bundled by Vite, and the Parquet
// extension is mirrored to /duckdb-ext (scripts/fetch-duckdb-ext.mjs), so no outside server is needed.
import * as duckdb from '@duckdb/duckdb-wasm';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';

const BUNDLES = {
  mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
  eh: { mainModule: ehWasm, mainWorker: ehWorker },
};

let connPromise;

async function init() {
  const bundle = await duckdb.selectBundle(BUNDLES);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(bundle.mainWorker));
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  const conn = await db.connect();

  // Parquet support is a DuckDB extension. Load it from our own mirror; if that ever fails,
  // fall back to DuckDB's official extension server.
  const mirror = new URL('duckdb-ext', window.location.href).href;
  try {
    await conn.query(`SET custom_extension_repository = '${mirror}'`);
    await conn.query('LOAD parquet');
  } catch {
    await conn.query('RESET custom_extension_repository');
    await conn.query('LOAD parquet');
  }

  const base = new URL('data/', window.location.href).href;
  for (const name of ['dim_players', 'dim_schools', 'fct_player_season']) {
    await db.registerFileURL(`${name}.parquet`, `${base}${name}.parquet`, duckdb.DuckDBDataProtocol.HTTP, false);
    await conn.query(`create table ${name} as select * from '${name}.parquet'`);
  }
  return conn;
}

// One shared connection. If loading fails (a dropped connection, say), the next call tries again.
export function getConn() {
  if (!connPromise) {
    connPromise = init().catch((e) => {
      connPromise = null;
      throw e;
    });
  }
  return connPromise;
}

// Run a query and get back plain JS objects.
export async function query(sql) {
  const conn = await getConn();
  const result = await conn.query(sql);
  return result.toArray().map((row) => row.toJSON());
}

export { lit } from './sql.js';
