// Loads the site's Parquet files into DuckDB running in the browser (DuckDB-WASM).
import * as duckdb from '@duckdb/duckdb-wasm';

let connPromise;

async function init() {
  // The DuckDB engine itself is served by the jsDelivr CDN (free), so our own hosting stays tiny.
  const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const workerUrl = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: 'text/javascript' })
  );
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(workerUrl));
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(workerUrl);

  const base = new URL('data/', window.location.href).href;
  const conn = await db.connect();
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
