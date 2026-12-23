import { mkdirSync } from "node:fs";
import { migrations } from "./schema";

export interface Db {
  q<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Several statements, no parameters. */
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  const wrap = (run: (sql: string, p?: unknown[]) => Promise<{ rows: unknown[] }>): Omit<Db, "tx" | "close"> => ({
    q: async <T,>(sql: string, params?: unknown[]) => (await run(sql, params)).rows as T[],
    exec: async (sql) => void (await run(sql)),
  });
  return {
    ...wrap((s, p) => pool.query(s, p)),
    async tx(fn) {
      const client = await pool.connect();
      const inner: Db = {
        ...wrap((s, p) => client.query(s, p)),
        tx: (f) => f(inner),
        close: async () => {},
      };
      try {
        await client.query("begin");
        const out = await fn(inner);
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

export async function openEmbedded(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) mkdirSync(dir, { recursive: true });
  const lite = dir ? await PGlite.create(dir) : await PGlite.create();
  type Runner = Pick<typeof lite, "query" | "exec">;
  const wrap = (r: Runner): Omit<Db, "tx" | "close"> => ({
    q: async <T,>(sql: string, params?: unknown[]) => (await r.query<T>(sql, params)).rows,
    exec: async (sql) => void (await r.exec(sql)),
  });
  return {
    ...wrap(lite),
    tx: (fn) =>
      lite.transaction(async (t) => {
        const inner: Db = { ...wrap(t as unknown as Runner), tx: (f) => f(inner), close: async () => {} };
        return fn(inner);
      }),
    close: () => lite.close(),
  };
}

export async function migrate(db: Db) {
  await db.tx(async (t) => {
    // Serialises processes that start at the same moment.
    await t.q("select pg_advisory_xact_lock(727274)");
    await t.exec("create table if not exists schema_migrations (id text primary key, at timestamptz not null default now())");
    const done = new Set((await t.q<{ id: string }>("select id from schema_migrations")).map((r) => r.id));
    for (const m of migrations) {
      if (done.has(m.id)) continue;
      await t.exec(m.sql);
      await t.q("insert into schema_migrations (id) values ($1)", [m.id]);
    }
  });
}

const g = globalThis as { __pinkdraftDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  g.__pinkdraftDb ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.NODE_ENV === "production" && !process.env.EMBEDDED_DB_DIR)
      throw new Error("Set DATABASE_URL. The embedded database lives in a local folder, and hosts wipe that on every deploy.");
    const db = url ? await openPostgres(url) : await openEmbedded(process.env.EMBEDDED_DB_DIR ?? ".data/db");
    await migrate(db);
    return db;
  })().catch((e) => {
    g.__pinkdraftDb = undefined;
    throw e;
  });
  return g.__pinkdraftDb;
}

/** Tests swap in an in-memory database. */
export function setDb(db: Db) {
  g.__pinkdraftDb = Promise.resolve(db);
}
