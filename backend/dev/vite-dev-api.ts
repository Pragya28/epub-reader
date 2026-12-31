import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { PGlite } from "@electric-sql/pglite";
import type { Plugin } from "vite";

import type { BlobStore } from "../blob/blob.js";

const BLOB_PATH = "/dev-blob/";
const EXPIRE_PATH = "/dev-expire/";

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, String(value));
  }
  return new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers,
    body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
  });
}

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

// Serves api/ from `pnpm dev`, so sync works locally. The handlers are the real
// ones; the database is in-process and the archives are held in memory, so
// everything is lost on restart and no environment variable is read.
export function devApi(): Plugin {
  const archives = new Map<
    string,
    { bytes: Uint8Array<ArrayBuffer>; etag: string }
  >();
  const blobStore: BlobStore = {
    signPut: async (key) => BLOB_PATH + key,
    signGet: async (key) => BLOB_PATH + key,
    etag: async (key) => archives.get(key)?.etag ?? null,
    delete: async (key) => {
      archives.delete(key);
    },
  };
  let database: Promise<PGlite> | undefined;

  async function handleBlob(request: Request, key: string): Promise<Response> {
    if (request.method === "PUT") {
      const bytes = new Uint8Array(await request.arrayBuffer());
      const etag = `"${createHash("md5").update(bytes).digest("hex")}"`;
      archives.set(key, { bytes, etag });
      return new Response(null, { headers: { ETag: etag } });
    }
    const archive = archives.get(key);
    return archive
      ? new Response(archive.bytes, { headers: { ETag: archive.etag } })
      : new Response(null, { status: 404 });
  }

  // Ages a device past the idle limit, which otherwise takes a week to reach.
  async function handleExpire(deviceId: string): Promise<Response> {
    const pg = await database;
    const result = await pg?.query(
      "UPDATE devices SET last_seen_at = last_seen_at - interval '8 days' WHERE device_id = $1",
      [deviceId],
    );
    return new Response(null, { status: result?.affectedRows ? 204 : 404 });
  }

  return {
    name: "dev-api",
    apply: "serve",
    configureServer(server) {
      // Loaded through Vite, and only on the first request, so other uses of
      // the dev server don't pay for the database.
      const load = (path: string) => server.ssrLoadModule(path);

      async function handleApi(
        request: Request,
        name: string,
      ): Promise<Response> {
        const testDb = await load("/backend/tests/test-db.ts");
        database ??= testDb.createTestDb() as Promise<PGlite>;
        const pg = await database;

        // Set on every request: editing a backend file reloads its module,
        // which would otherwise go back to looking for the real services.
        const db = await load("/backend/db/db.ts");
        db.setQuery(
          async (sql: string, params?: unknown[]) =>
            (await pg.query(sql, params)).rows,
        );
        const blob = await load("/backend/blob/blob.ts");
        blob.setBlobStore(blobStore);

        const { POST } = await load(`/api/${name}.ts`);
        return POST(request);
      }

      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        const name = path.match(/^\/api\/([a-z]+)$/)?.[1];
        const isApi =
          name !== undefined &&
          req.method === "POST" &&
          existsSync(`${server.config.root}/api/${name}.ts`);
        const isExpire = req.method === "POST" && path.startsWith(EXPIRE_PATH);
        if (!isApi && !isExpire && !path.startsWith(BLOB_PATH)) return next();

        toRequest(req)
          .then((request) => {
            if (isApi) return handleApi(request, name);
            if (isExpire) return handleExpire(path.slice(EXPIRE_PATH.length));
            return handleBlob(request, path.slice(BLOB_PATH.length));
          })
          .then((response) => send(res, response))
          .catch(next);
      });
    },
  };
}
