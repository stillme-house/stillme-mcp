// Freshness tests: the public docs must not drift from the pinned
// facts. Everything checked here is offline — the pinned facts live
// in package.json ("stillme") and the docs must match them, so a
// stale version pin, a wrong demo link, a leaked internal tool name,
// or a dead install route fails `npm test` before it ships.
// Run: npm test (runs after test/bridge.test.mjs)
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (name) => readFileSync(`${root}${name}`, "utf8");
const pkg = JSON.parse(read("package.json"));
const readme = read("README.md");
const tools = read("TOOLS.md");
const llms = read("llms-install.md");
const bridge = read("index.mjs");
const mcpJson = JSON.parse(read(".mcp.json"));

const failures = [];
let total = 0;
function check(name, ok, detail = "") {
  total++;
  if (ok) return;
  failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}

const serverVersion = pkg.stillme?.serverVersion;
const demoEn = pkg.stillme?.demoUrlEn;
const demoId = pkg.stillme?.demoUrlId;

// 1. The pinned facts themselves are present and well-formed.
check("package.json stillme.serverVersion is a version", /^\d+\.\d+\.\d+$/.test(serverVersion || ""), `got ${serverVersion}`);
for (const [label, url] of [["demoUrlEn", demoEn], ["demoUrlId", demoId]]) {
  check(`package.json stillme.${label} is a wikiagent.id https URL`, typeof url === "string" && url.startsWith("https://wikiagent.id/") && url.endsWith("/"), `got ${url}`);
}
check("demo URLs differ by language", demoEn !== demoId);

// 2. TOOLS.md version pin matches the pinned server version, and
// README states the same version.
check("TOOLS.md pins the server version", tools.includes(`server version ${serverVersion}`), `TOOLS.md has no "server version ${serverVersion}"`);
check("README states the server version", readme.includes(`server version ${serverVersion}`), `README has no "server version ${serverVersion}"`);
check("TOOLS.md carries a snapshot date", /Snapshot taken \*\*\d+ [A-Z][a-z]+ \d{4}\*\*/.test(tools));

// 3. The English demo link is the English demo page, never the
// Indonesian one.
const demoLink = readme.match(/\[60-Second Memory Test\]\(([^)]+)\)/);
check("README has the 60-Second Memory Test link", !!demoLink);
if (demoLink) check("EN demo link points at /en/still-me/memory-test/", demoLink[1] === demoEn, `got ${demoLink[1]}`);
check("README never links the Indonesian demo page", !readme.includes(demoId), "README still links the ID demo URL");

// 4. The bridge User-Agent carries the package version.
check("index.mjs User-Agent matches package.json version", bridge.includes(`stillme-mcp/\${BRIDGE_VERSION}`) && bridge.includes(`BRIDGE_VERSION = "${pkg.version}"`), "User-Agent / BRIDGE_VERSION drifted from package.json");

// 5. TOOLS.md lists exactly the six public tools, and names connect
// as the keyed seventh — no more, no fewer, in the public list.
const publicSix = ["wake", "journal", "summary", "search_journal", "isi_jiwa", "upload_file"];
for (const name of publicSix) {
  check(`TOOLS.md lists public tool \`${name}\``, tools.includes(`| \`${name}\` |`), `no table row for \`${name}\``);
}
check("TOOLS.md states six public, seven with a key", tools.includes("six in public discovery; seven with a connection key"));
check("TOOLS.md names connect as the keyed seventh", tools.includes("`connect`"));

// 6. No internal tool ever appears in the public snapshot, not even
// by its Indonesian name. Checked on backticked tokens, so prose
// words and the public `search_journal` do not trip it.
const internal = new Set(["cari", "tulis", "kirim", "kotak_masuk", "send", "inbox", "search", "write"]);
const leaked = [...tools.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((t) => internal.has(t));
check("TOOLS.md lists no internal tool", leaked.length === 0, `leaked: ${[...new Set(leaked)].join(", ")}`);

// 7. No internal filenames, phases, or house-internals in the snapshot.
for (const word of ["terkini", "Bab ", "Tahap", "Stage", "house journal"]) {
  check(`TOOLS.md has no internal term ${JSON.stringify(word)}`, !tools.includes(word));
}

// 8. .mcp.json resolves index.mjs from the config file's own folder,
// so it works from any working directory. A bare relative path only
// works when the client happens to start in the repo; an absolute
// path only works on one machine.
const args = mcpJson.mcpServers?.stillme?.args || [];
check(".mcp.json launches node", mcpJson.mcpServers?.stillme?.command === "node");
check(".mcp.json arg resolves from the config file", args[0] === "${workspaceFolder}/index.mjs", `got ${JSON.stringify(args)}`);
check(".mcp.json has no absolute path", !args.some((a) => a.startsWith("/") || /^[A-Za-z]:\\/.test(a)));

// 9. The VS Code install button launches the clone, never npx: the
// npm package does not exist, so npx -y stillme-mcp is a 404. (The
// README may warn readers against npx in prose; it must never tell
// them to run it.)
check("README never tells readers to run npx -y", !readme.includes("npx -y"), "README still shows an npx -y install");
const installLink = readme.match(/\[Install in VS Code\]\(([^)]+)\)/);
check("README has the VS Code install button", !!installLink);
if (installLink) {
  let decoded;
  try {
    decoded = JSON.parse(decodeURIComponent(decodeURIComponent(new URL(installLink[1]).searchParams.get("url")).replace(/^vscode:mcp\/install\?/, "")));
  } catch { decoded = null; }
  check("install button JSON decodes", !!decoded);
  if (decoded) {
    check("install button runs node, not npx", decoded.command === "node", `got ${decoded.command}`);
    check("install button arg resolves from the workspace folder", Array.isArray(decoded.args) && decoded.args[0] === "${workspaceFolder}/index.mjs", `got ${JSON.stringify(decoded.args)}`);
  }
}

// 10. llms-install.md documents what the bridge really does without
// a key, and no longer carries the false error line.
check("llms-install.md drops the false key error", !llms.includes("STILLME_CONNECTION_KEY is not set"));
check("llms-install.md documents keyless forwarding", llms.includes("forwards without credentials"));
check("llms-install.md states the expected bridge result", llms.includes("bridge tests: 6/6 passed"));
check("llms-install.md states the expected freshness result", llms.includes("freshness tests:"));

// 11. No personal name in any public text.
for (const [label, text] of [["README.md", readme], ["TOOLS.md", tools], ["llms-install.md", llms]]) {
  check(`${label} names no person`, !/\bHan\b/.test(text), `${label} still contains the name "Han"`);
}

if (failures.length) {
  console.error(`freshness tests: ${failures.length} failure(s) of ${total}:`);
  for (const f of failures) console.error(`  FAIL ${f}`);
  process.exit(1);
}
console.log(`freshness tests: ${total}/${total} passed`);
