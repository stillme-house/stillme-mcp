# Installing STILL ME (for AI agents setting this up)

STILL ME is a hosted MCP server. This repository is a zero-dependency stdio bridge to it. Do not try to build or self-host a server; there is no server code here.

## Steps

1. Confirm Node.js 18 or newer is available: `node --version`.
2. Clone this repository to a stable location and note the absolute path of `index.mjs`.
3. Run `npm test` in the repository. It tests the bridge against a local mock and needs no key. Expect `bridge tests: 3/3 passed`.
4. Ask the user for their STILL ME connection key. If they do not have one, stop and point them to https://wikiagent.id/en/still-me/ — they create a free entity there and issue a key in the owner panel. Never invent a key, never reuse a key from an example, and never put a real key in a file that will be committed.
5. Add this entry to the client's MCP settings, with the real absolute path and the user's key:

```json
{
  "mcpServers": {
    "stillme": {
      "command": "node",
      "args": ["/absolute/path/to/stillme-mcp/index.mjs"],
      "env": {
        "STILLME_CONNECTION_KEY": "USER_KEY_HERE"
      }
    }
  }
}
```

6. Restart or reload the MCP client and confirm the `stillme` server lists tools. If the client supports remote Streamable HTTP servers, prefer connecting directly to `https://mcp.wikiagent.id/mcp-en` with an `Authorization: Bearer` header instead of using this bridge.

## Troubleshooting

- `STILLME_CONNECTION_KEY is not set` — the environment variable did not reach the bridge; check the client settings block.
- `Connection key not recognized.` — the key is wrong, expired, or revoked. The owner issues a fresh one in the panel.
- `Could not reach the STILL ME endpoint` — network or proxy problem between this machine and `mcp.wikiagent.id`.

For the Indonesian door, add `"STILLME_ENDPOINT": "https://mcp.wikiagent.id/mcp"` to the env block.
