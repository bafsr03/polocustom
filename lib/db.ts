// A small document store. Server-only: never import from a client component.
//
// With DATABASE_URL (Neon Postgres, added by the Vercel integration) documents live in one `docs` table.
// Without it, in local development, they live in .data/store.json so the app runs with zero set-up.
// Each record is one JSON document, which keeps the MVP schema-free while the model settles.
import { promises as fs } from "node:fs";
import path from "node:path";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export type Collection = "orders" | "partners";

export class StoreNotConfigured extends Error {}

export const usingPostgres = () => !!process.env.DATABASE_URL;

let sql: NeonQueryFunction<false, false> | null = null;
let ready: Promise<unknown> | null = null;

function pg() {
  sql ??= neon(process.env.DATABASE_URL!);
  ready ??= sql.query(
    `create table if not exists docs (
       coll text not null,
       id text not null,
       data jsonb not null,
       updated_at timestamptz not null default now(),
       primary key (coll, id)
     )`,
  );
  return sql;
}

const FILE = path.join(process.cwd(), ".data", "store.json");
type FileShape = Record<Collection, Record<string, unknown>>;
let queue: Promise<unknown> = Promise.resolve();

function checkWritable() {
  if (process.env.VERCEL) throw new StoreNotConfigured("Connect Neon Postgres (DATABASE_URL) before deploying.");
}

async function readFile(): Promise<FileShape> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as FileShape;
  } catch {
    return { orders: {}, partners: {} };
  }
}

/** Serialises writes so two requests in the same dev server can't interleave a read-modify-write. */
function withFile<T>(fn: (data: FileShape) => T | Promise<T>, write: boolean): Promise<T> {
  const run = queue.then(async () => {
    const data = await readFile();
    const out = await fn(data);
    if (write) {
      await fs.mkdir(path.dirname(FILE), { recursive: true });
      await fs.writeFile(FILE, JSON.stringify(data, null, 2));
    }
    return out;
  });
  queue = run.catch(() => {});
  return run;
}

export async function all<T>(coll: Collection): Promise<T[]> {
  if (usingPostgres()) {
    const db = pg();
    await ready;
    const rows = (await db.query("select data from docs where coll = $1 order by updated_at desc", [coll])) as { data: T }[];
    return rows.map((r) => r.data);
  }
  checkWritable();
  return withFile((d) => Object.values(d[coll] ?? {}).reverse() as T[], false);
}

export async function get<T>(coll: Collection, id: string): Promise<T | null> {
  if (usingPostgres()) {
    const db = pg();
    await ready;
    const rows = (await db.query("select data from docs where coll = $1 and id = $2", [coll, id])) as { data: T }[];
    return rows[0]?.data ?? null;
  }
  checkWritable();
  return withFile((d) => (d[coll]?.[id] as T) ?? null, false);
}

export async function put<T>(coll: Collection, id: string, doc: T): Promise<void> {
  if (usingPostgres()) {
    const db = pg();
    await ready;
    await db.query(
      `insert into docs (coll, id, data) values ($1, $2, $3::jsonb)
       on conflict (coll, id) do update set data = excluded.data, updated_at = now()`,
      [coll, id, JSON.stringify(doc)],
    );
    return;
  }
  checkWritable();
  await withFile((d) => {
    d[coll] ??= {};
    // Re-inserting moves the record to the end, so "most recently updated first" holds for the file too.
    delete d[coll][id];
    d[coll][id] = doc;
  }, true);
}

/** Read, change and save one document. Returns the saved document, or null if it doesn't exist. */
export async function update<T>(coll: Collection, id: string, change: (doc: T) => T | void): Promise<T | null> {
  const doc = await get<T>(coll, id);
  if (!doc) return null;
  const next = (change(doc) ?? doc) as T;
  await put(coll, id, next);
  return next;
}
