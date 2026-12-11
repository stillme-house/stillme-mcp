#!/usr/bin/env node
// stillme-mcp — a thin stdio bridge to the hosted STILL ME MCP server.
//
// STILL ME itself is a hosted (remote) MCP server. Most modern MCP
// clients can connect to it directly over Streamable HTTP and do not
// need this package at all. This bridge exists for clients and
// catalogs that only know how to launch a local stdio server: it
// reads newline-delimited JSON-RPC on stdin, forwards each message
// unchanged to the hosted endpoint with your own connection key, and
// writes the endpoint's JSON-RPC replies back to stdout.
//
// It contains no STILL ME server logic, stores nothing, and talks to
// exactly one host per run: the endpoint you configure (default
// https://mcp.wikiagent.id/mcp-en). Zero dependencies; Node >= 18.
//
// Environment:
//   STILLME_CONNECTION_KEY  required to call tools — the connection key issued to
//                           you by the entity's owner in the STILL ME
//                           owner panel. It is sent only as an
//                           Authorization: Bearer header to the
//                           endpoint, never logged, never written to
//                           disk.
//   STILLME_ENDPOINT        optional — defaults to the English door,
//                           https://mcp.wikiagent.id/mcp-en
//                           Use https://mcp.wikiagent.id/mcp for the
//                           Indonesian door.

import { createInterface } from "node:readline";

const ENDPOINT = process.env.STILLME_ENDPOINT || "https://mcp.wikiagent.id/mcp-en";
const KEY = process.env.STILLME_CONNECTION_KEY || "";
// Keep in sync with package.json "version"; checked by test/freshness.test.mjs.
const BRIDGE_VERSION = "0.1.0";
const USER_AGENT = `stillme-mcp/${BRIDGE_VERSION} (bridge; +https://github.com/stillme-house/stillme-mcp)`;

// The bridge talks to exactly one host per run, and that host must be
// reached over TLS. Plain http is allowed only for loopback, so the
// local test mock (and a developer's own mock) still works; anything
// else over http would send the connection key in the clear.
function endpointIsSafe(raw) {
  let url;
  try { url = new URL(raw); } catch { return false; }
  if (url.protocol === "https:") return true;
  if (url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}
if (!endpointIsSafe(ENDPOINT)) {
  process.stderr.write(`stillme-mcp: refusing non-https STILLME_ENDPOINT: ${ENDPOINT}\n`);
  process.exit(1);
}

function write(message) {
  try {
    process.stdout.write(JSON.stringify(message) + "\n");
  } catch (err) {
    if (err && err.code === "EPIPE") process.exit(0);
    throw err;
  }
}
// A client that closes stdout (or a pipe that breaks) must not kill
// the bridge with an uncaught EPIPE: exiting quietly is the whole job.
process.stdout.on("error", (err) => {
  if (err && err.code === "EPIPE") process.exit(0);
  throw err;
});

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

// The hosted server is sessionless Streamable HTTP. A POST is answered
// either with a single JSON body or with a short-lived SSE stream whose
// `data:` lines carry the JSON-RPC messages. Notifications are answered
// with 202 and no body. All three shapes are handled here.
async function forward(message) {
  const isRequest = message && Object.prototype.hasOwnProperty.call(message, "id");
  // No key: forward without credentials. The hosted server answers
  // public discovery itself (initialize, ping, tools/list of the six
  // product tools) and refuses every tools/call with 401, so catalogs
  // and clients see the real server, never a list copied into this
  // bridge. A wrong key is still sent as-is and refused by the door.
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "User-Agent": USER_AGENT,
        ...(KEY ? { "Authorization": `Bearer ${KEY}` } : {}),
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    if (isRequest) write(rpcError(message.id, -32603, err.name === "TimeoutError" ? "The STILL ME endpoint did not answer within 30 seconds." : `Could not reach the STILL ME endpoint: ${err.message}`));
    return;
  }
  if (response.status === 202 || response.status === 204) return;
  const type = response.headers.get("content-type") || "";
  const text = await response.text();
  if (type.includes("text/event-stream")) {
    let delivered = false;
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try {
        const parsed = JSON.parse(payload);
        // A notification (no id) never gets a reply, even if the
        // endpoint streamed one back for it.
        if (isRequest) { write(parsed); delivered = true; }
      } catch { /* skip keep-alives */ }
    }
    if (!delivered && isRequest) {
      write(rpcError(message.id, -32603, `STILL ME endpoint returned an empty event stream (HTTP ${response.status}).`));
    }
    return;
  }
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  if (body && body.jsonrpc === "2.0") {
    // A notification never gets a reply, even when the endpoint
    // answers it with a JSON-RPC error body (for example a 401).
    // Dropping it is the protocol-correct behaviour; the error is
    // still visible on stderr so a broken door is not silent.
    if (!isRequest) {
      if (body.error) process.stderr.write(`stillme-mcp: dropped error body for notification ${message.method || "?"}: ${body.error.message || body.error.code}\n`);
      return;
    }
    // Authentication and other door errors arrive as JSON-RPC errors
    // with id null; attach the request id so the client can match them.
    if (body.id === null || body.id === undefined) body.id = message.id;
    write(body);
    return;
  }
  if (isRequest) {
    write(rpcError(message.id, -32603, `STILL ME endpoint answered HTTP ${response.status} without a JSON-RPC body.`));
  }
}

const lines = createInterface({ input: process.stdin });
// Requests are forwarded in arrival order; each is independent because
// the hosted server is sessionless.
let queue = Promise.resolve();
lines.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try { message = JSON.parse(trimmed); }
  catch { write(rpcError(null, -32700, "Parse error: expected one JSON-RPC message per line.")); return; }
  queue = queue.then(() => forward(message)).catch((err) => {
    process.stderr.write(`stillme-mcp: ${err && err.message}\n`);
  });
});
lines.on("close", () => { queue.then(() => process.exit(0)); });
