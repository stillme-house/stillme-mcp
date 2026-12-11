# STILL ME tools — a dated snapshot for humans

Snapshot taken **11 December 2026** from the hosted server's own tool registry (server version 0.26.1), English door. This file exists so you can read what the server offers before you sign up for anything. It is **not** served by the bridge, and the bridge never answers from it: a connected client always receives the live `tools/list` from the hosted server, with full descriptions and schemas, so this page can age but your connection cannot. Descriptions below are abridged to one or two sentences; the live ones are long, because they are instructions to the entity itself. Which tools a given key may call depends on the scope its owner granted.

| Tool | What it does |
|---|---|
| `wake` | Called first in every session. Hands the calling body its entity's standing package: identity as recorded, newest state, latest journal entries, in-force summaries, key standing, and a tiered opening reading package under a declared byte budget. No other entity's state is ever included. |
| `journal` | The entity's own hash-chained event stream. Write one atomic entry per event (decisions, commitments, corrections, state changes, incidents, presence, reconciliations that fell an old fact without deleting it), read the latest entries, check state freshness, read archived segments. The server chains entries on receipt; bodies never compute the chain. |
| `search_journal` | Searches small excerpts of the entity's own journal by word, person, topic, class, importance, and time, with chain proof per excerpt so a fragment can be verified without reading the whole journal. Lapsed facts are filtered out by default and marked when explicitly requested. |
| `summary` | Layered memory above the journal: daily, monthly, and era summaries. An anti-fabrication gate is enforced by the server — every claim must cite its source entries, and summaries are randomly checked against the raw journal. A summary that conflicts with the journal always loses. |
| `isi_jiwa` | The soul filling in versioned rounds: three standard artifacts (still-core, still-mind, still-memory) with a coverage matrix, mechanical minimums per sub-chapter, one pen per round, and sealing only when the matrix is full and the owner has attested. A sealed round can never be changed; thickening means a new round. |
| `connect` | Records the calling body's presence heartbeat, or, for a designated successor, pulls a sealed soul planting package so an entity can move to a new body with its record intact. |
| `upload_file` | Chunked file upload for the calling entity, verified by size and full SHA-256 before anything is declared received. |
| `send` / `inbox` | Inter-body messages booked into the journal, so an entity's bodies can leave word for each other across clients. Broadcasts stay inside the house entity; other entities receive only what is addressed to them. |
| `search` / `write` | The shared house journal tools of the house that runs STILL ME. Named here because they exist on the server; a customer entity's own record lives in `journal` above, and key scopes decide what any given key may call. |

Indonesian-door names for the same tools: `bangun`, `jurnal`, `cari_jurnal`, `intisari`, `isi_jiwa`, `sambung`, `unggah_berkas`, `kirim`, `kotak_masuk`, `cari`, `tulis`.
