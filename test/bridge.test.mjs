// Bridge tests against a local mock of the hosted endpoint's three
// answer shapes: SSE stream, JSON-RPC error body, and 202 for
// notifications. Run: npm test
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert";

const seen = [];
const upstream = createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const msg = JSON.parse(raw);
    seen.push({ auth: req.headers.authorization, ua: req.headers["user-agent"], msg });
    // A door that answers a notification with a JSON-RPC error body:
    // the bridge must drop it, never write it to stdout.
    if (!("id" in msg) && msg.method === "notifications/boom") {
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32600, message: "Boom on a notification." }, id: null }));
    }
    if (!req.headers.authorization && msg.method !== "tools/call") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      return res.end(`event: message
data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { echoed: msg.method, public: true } })}

`);
    }
    if (req.headers.authorization !== "Bearer test-key") {
      res.writeHead(401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Connection key not recognized." }, id: null }));
    }
    if (!("id" in msg)) { res.writeHead(202); return res.end(); }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { echoed: msg.method } })}\n\n`);
  });
});
await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
const endpoint = `http://127.0.0.1:${upstream.address().port}/mcp-en`;

function runBridge(env, lines) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["index.mjs"], { env: { ...process.env, STILLME_ENDPOINT: endpoint, ...env } });
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    child.on("close", () => resolve(out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))));
    child.stdin.end(lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  });
}

// Spawns the bridge against an endpoint it must refuse, and reports
// its exit code and stderr without feeding it any input.
function runBridgeRefused(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["index.mjs"], { env: { ...process.env, ...env } });
    let err = "";
    child.stderr.on("data", (c) => (err += c));
    child.on("close", (code) => resolve({ code, err }));
    child.stdin.end();
  });
}

// 1. SSE answer is unwrapped; the key travels only as a Bearer header.
let replies = await runBridge({ STILLME_CONNECTION_KEY: "test-key" }, [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
]);
assert.equal(replies.length, 2, "notification must produce no reply");
assert.deepEqual(replies[0].result, { echoed: "initialize" });
assert.deepEqual(replies[1].result, { echoed: "tools/list" });
assert.ok(seen.every((s) => s.auth === "Bearer test-key"));

// 2. A door error (401, id null) is matched back to the request id.
replies = await runBridge({ STILLME_CONNECTION_KEY: "wrong" }, [
  { jsonrpc: "2.0", id: 7, method: "initialize", params: {} },
]);
assert.equal(replies[0].id, 7);
assert.equal(replies[0].error.code, -32001);

// 3. No key: forwarded without credentials; the server answers
// public discovery and refuses tools/call. Nothing is faked locally.
replies = await runBridge({ STILLME_CONNECTION_KEY: "" }, [
  { jsonrpc: "2.0", id: 1, method: "tools/list" },
  { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "journal" } },
]);
assert.deepEqual(replies[0].result, { echoed: "tools/list", public: true });
assert.equal(replies[1].error.code, -32001);
assert.ok(seen.slice(-2).every((s) => !s.auth));

// 4. Every request carries the product User-Agent, key or no key.
assert.ok(seen.length > 0);
assert.ok(seen.every((s) => typeof s.ua === "string" && s.ua.startsWith("stillme-mcp/")), "User-Agent must be stillme-mcp/<version>");

// 5. A non-https, non-loopback endpoint is refused before any input
// is read. (Loopback http stays allowed: tests 1-3 above already
// run against http://127.0.0.1.)
const refused = await runBridgeRefused({ STILLME_ENDPOINT: "http://example.com/mcp" });
assert.equal(refused.code, 1, "non-https endpoint must exit 1");
assert.match(refused.err, /refusing non-https/);

// 6. A JSON-RPC error body answering a notification is dropped: the
// client sees no reply at all, and the bridge stays alive for the
// request that follows it.
replies = await runBridge({ STILLME_CONNECTION_KEY: "test-key" }, [
  { jsonrpc: "2.0", method: "notifications/boom" },
  { jsonrpc: "2.0", id: 9, method: "tools/list" },
]);
assert.equal(replies.length, 1, "notification error body must produce no reply");
assert.deepEqual(replies[0].result, { echoed: "tools/list" });

upstream.close();
console.log("bridge tests: 6/6 passed");
