// Only the three Storage operations used by the server SDK. Objects live in
// memory for one test run. This cannot validate a deployed bucket's RLS.
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";

const bucket = "/storage/v1/object/meal-photos";

export async function startTestStorage() {
  const key = randomBytes(32).toString("hex");
  const objects = new Map();
  const server = createServer(async (request, response) => {
    function json(status, data) {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(data));
    }

    if (request.headers.apikey !== key || request.headers.authorization !== `Bearer ${key}`) {
      return json(401, { error: "Invalid test credential" });
    }

    const { pathname } = new URL(request.url, "http://127.0.0.1");
    try {
      if (request.method === "DELETE" && pathname === bucket) {
        const { prefixes } = JSON.parse((await buffer(request)).toString());
        const removed = prefixes.filter(name => objects.delete(name));
        return json(200, removed.map(name => ({ name })));
      }
      if (!pathname.startsWith(bucket + "/users/")) return json(404, { error: "Unknown object" });
      const name = pathname.slice(bucket.length + 1);
      if (request.method === "POST") {
        if (objects.has(name)) return json(409, { error: "Duplicate object" });
        const body = new Response(await buffer(request), {
          headers: { "content-type": request.headers["content-type"] },
        });
        const file = (await body.formData()).get("");
        if (!(file instanceof Blob) || !["image/jpeg", "image/webp"].includes(file.type) || file.size > 1048576) {
          return json(400, { error: "Invalid photo" });
        }
        objects.set(name, file);
        return json(200, { Id: randomUUID(), Key: "meal-photos/" + name });
      }
      const file = objects.get(name);
      if (request.method === "GET" && file) {
        response.writeHead(200, { "content-type": file.type });
        return response.end(new Uint8Array(await file.arrayBuffer()));
      }
      return json(404, { error: "Unknown object" });
    } catch {
      return json(400, { error: "Malformed storage request" });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    key,
    url: `http://127.0.0.1:${server.address().port}`,
    assertEmpty() {
      if (objects.size) throw new Error("Photo cleanup left objects in test Storage");
    },
    async [Symbol.asyncDispose]() {
      await server[Symbol.asyncDispose]();
    },
  };
}
