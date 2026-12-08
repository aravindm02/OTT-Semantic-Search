# OTT Semantic Search — POC

Natural-language movie/series search ("a suspense movie where a police officer investigates a
mysterious murder") for an OTT catalogue. **Everything is free and runs locally**:
Ollama (embeddings) + Elasticsearch 8 kNN (vectors) + MongoDB + Kafka. No API keys, no paid calls.

This is a **standalone project** — it does not touch any production OTT repo. It is
built so each part maps 1-to-1 onto a production service later (see [Moving to production](#moving-to-production)).

## Architecture

```
INDEXING (event-driven, offline)
 POST /api/v1/cms/*  (stand-in for mediadetails-api)
   ├─ writes MongoDB master_detail
   ├─ writes keyword index poc_content          (= the existing OTT ES index)
   └─ emits Kafka content-invalidation (v2)     (= same payload mediadetails-api emits today)
                         │
                         ▼
 npm run worker  (= new ai-indexer service)
   Mongo master_detail → embedding text (title + story + genres + cast + themes)
   → Ollama embedding → poc_content_vectors (dense_vector, cosine, HNSW)
   idempotent: eventId dedupe + text-hash skip; retries; dead-letter collection

SEARCH (online)
 GET /api/v1/ai/search?q=...&mode=hybrid|semantic|keyword|compare
   1. embed query (Ollama, cached)
   2. kNN on poc_content_vectors → candidate ids            (no access logic here)
   3. ids → access filter on poc_content                     (published, maturity, geo, sho_type)
   4. hybrid: keyword (today's OTT search query) + semantic fused with RRF
   5. if Ollama / vector index fails → keyword results, mode_used = "keyword-fallback"
```

Rule carried over from the plan: **the vector index only proposes candidates; access rules are
always enforced on the content index.** The evaluation fails if anything leaks.

## Prerequisites (all free)

| Tool | Install |
|---|---|
| Node.js ≥ 18.17 | already present (v18.20) |
| Docker + Compose | https://docs.docker.com/engine/install/ |
| Ollama | `curl -fsSL https://ollama.com/install.sh \| sh` — or use the compose `ollama` profile |

RAM: ES is capped at 512 MB heap; bge-m3 needs ~1.2 GB when loaded. Close heavy apps if tight.

## Run it without Docker or sudo (this laptop)

`scripts/local-stack.sh` downloads the official Ollama, Elasticsearch 8.15.3 and Kafka 3.8.0 builds
(sha512-verified) into `~/.local/share/ott-poc-runtime` and runs them as your own user.
Kafka uses the JDK bundled with Elasticsearch, and MongoDB is the local install on :27017.

```bash
npm run stack:install          # one-time, ~3–4 GB
npm run stack:start            # Ollama :11434, ES :9200 (512 MB heap), Kafka :9092 (256 MB heap)
npm run stack:status
npm run stack:pull-model       # ollama pull $EMBEDDING_MODEL into the runtime dir
npm run stack:stop
```

Then continue from `npm run embed:compare` below.

## Run it with Docker

```bash
cp .env.example .env
docker compose up -d                       # ES + Kafka (uses your local MongoDB; none? add --profile mongo)
ollama pull bge-m3                         # or: docker compose --profile ollama up -d && docker exec poc-ollama ollama pull bge-m3
npm install

npm run embed:compare                      # Day 2: see similarity numbers (needs only Ollama)
npm run seed                               # sample catalogue → Mongo + keyword index
npm run backfill                           # embed everything → vector index
npm run health                             # all four checks should be ok

npm run dev                                # API + demo page on http://localhost:4000
npm run worker                             # (2nd terminal) incremental indexing from Kafka
npm run evaluate                           # P@5 / R@10 / MRR / latency / leakage per mode
```

> MongoDB: by default the POC uses the MongoDB already running on localhost:27017 and writes only
> to its own database `ott_poc`. Without a local Mongo, start the container with
> `docker compose --profile mongo up -d`.

## API

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/api/v1/ai/search` | `q` (2–300 chars), `mode` = `hybrid` (default) · `semantic` · `keyword` · `compare`, `page`, `limit` (≤50), `sho_type` |
| GET | `/api/v1/ai/browse` | default catalogue listing (newest first) with the same access filter; `sho_type`, `page`, `limit` (≤100) |
| GET | `/api/v1/posters/:slug.svg` | generated offline poster (used when a title has no `poster_url`) |
| GET | `/api/v1/health` | ES, Mongo, Ollama (+ model pulled), vector index doc count |
| POST | `/api/v1/cms/content` | create (body: title, description, genres, …, `is_published: 1`) |
| PUT | `/api/v1/cms/content/:id` | update → worker re-embeds only if the text changed |
| POST | `/api/v1/cms/content/:id/publish` · `/unpublish` · `/archive` | visibility changes → vector upsert/delete |
| DELETE | `/api/v1/cms/content/:id` | delete → vector deleted |
| POST | `/api/v1/cms/resync` | full re-embed through the worker |

Profile context uses headers, as the OTT apps do: `x-profile-maturity: 0–5` or
`x-profile-type: kids`, and `device_countrycode: IN`.

```bash
curl -s 'localhost:4000/api/v1/ai/search?q=movies+about+AI+and+space+exploration&mode=compare' | jq '.response | map_values([.results[].title])'
curl -s -H 'x-profile-type: kids' 'localhost:4000/api/v1/ai/search?q=scary+haunted+house' | jq '.response.results[].title'
```

## Demo page

`http://localhost:4000` opens on the full catalogue (100 visible titles: 58 movies, 36 series, 4 micro series, 2
live; 11 languages; 1996–2024; U→18+; India-only, USA-only, UK-only, blocked-in-Brazil and blocked-in-India titles) as a poster grid.
Typing ≥3 characters switches to semantic results (debounced); tabs filter by type, and the profile
and country selectors re-run browse/search under those access rules. Deep links work:
`/?q=haunted+house&mode=hybrid&profile=kids&country=BR`.

`SEMANTIC_MAX_GAP` (default 0.08) trims results to those close to the best match. Measured on the
golden set: 0.08 keeps 100% of relevant titles (median 8 results/query); 0.06 → 95%; 0.04 → 87%.

## Query understanding (filters + meaning)

Embeddings understand meaning, not numbers or formats, so every non-keyword search first runs
`src/modules/search/query-parser.js` (rule-based, deterministic, unit-tested):

| Viewer types | Hard filters (pre-filter kNN + content index) | Meaning sent to embeddings | Genre preference (soft boost) |
|---|---|---|---|
| thriller movies in 2000 | Movies · 2000 | "thriller" | Thriller |
| movies on 2018 / movies from the 2000s | Movies · 2018 / 2000–2009 | — (pure listing) | — |
| comedy series after 2021 | Series · ≥2022 | "comedy" | Comedy |
| hindi thriller / bollywood horror movies | language hi (· Movies) | "thriller" / "horror" | Thriller / Horror |
| kids movies / cartoons for toddlers | for kids (age ≤ 7+) (· Movies) | "kids" / "cartoons toddlers" | — / Animation |

* Years: `in/on/from 2018`, `2018 movies`, `after/since/before/until 2010`, `between 1999 and 2005`, `2018-2021`,
  decades (`2000s`, `the 90s`), `latest/new/recent` (last 3 years). Formats: movie/film, series/show,
  micro series/shorts, live. Languages: hindi/bollywood, telugu, tamil, english, spanish, french, portuguese, …
* Genre words (scary→Horror, funny→Comedy, suspense→Thriller, …) are a **soft** boost
  (`SEMANTIC_GENRE_BOOST=0.02`, chosen on the golden set: fixes "scary movies" with MRR still 1.0) —
  never a filter, so "AI that predicts crime" still finds the AI title.
* Nothing matches, or nothing in the asked genre? Filters relax in order year → language → format
  (never "for kids") and the response says so (`understood.relaxed`); the page strikes the chip through.
* Keyword mode stays the raw "OTT search today" baseline (no parsing).
* `npm run field-test` runs 17 real-world phrasings and prints understood filters + results;
  `npm run field-test -- "your query"`; `FIELD_PROFILE=kids FIELD_COUNTRY=BR` to change the viewer.

## Project layout

```
src/
  config.js                         env → config
  clients/                          elastic, mongo, kafka (lazy connections)
  modules/
    embeddings/embedding.service.js Ollama /api/embed, model prefixes, query cache, dims probe
    content/content.text.js         master_detail → embedding text, hash, keyword doc
    indexing/indexes.js             keyword + vector index mappings
    indexing/vector-indexing.service.js  sync one title / backfill all
    cms/                            mediadetails-api stand-in + content-invalidation events
    search/                         access-filter, keyword, semantic, RRF hybrid, routes
    health/health.js
  workers/content-index.worker.js   Kafka consumer (ai-indexer)
  data/                             sample catalogue (fictional) + golden queries
scripts/                            seed, backfill, compare-embeddings, evaluate, health
public/index.html                   demo page (compare modes side by side)
test/unit.test.js                   node --test (no infra needed)
```

## 12-day schedule on this project

| Day | Do | Done when |
|---|---|---|
| 1 | Install Docker/Ollama, `docker compose up -d`, `ollama pull bge-m3` | `npm run health` shows ES/Mongo/Ollama ok |
| 2 | `npm run embed:compare`; try `EMBEDDING_MODEL=nomic-embed-text` too | clear gap between similar and unrelated, cross-lingual pairs close |
| 3 | `npm run seed && npm run backfill`; read `indexes.js` | vector index has 40+ docs |
| 4 | `npm run dev`; call `/ai/search` in all modes | API answers < 2 s |
| 5 | `npm run evaluate`; add your own queries to `golden-queries.js` | report saved, hybrid ≥ keyword on P@5 |
| 6 | Demo page (Angular comes when integrating into frontend_v1) | side-by-side compare works |
| 7 | Grow the catalogue to 100+ (copy a sanitised export of dev `master_detail`) | backfill + evaluate rerun |
| 8 | Kids/geo/unpublished cases; `evaluate` leakage | **leaks = 0** |
| 9 | `npm run worker`; create/update/unpublish/delete via `/cms` | vector index follows within seconds; replay = no re-embed |
| 10 | Stop Ollama → search still answers (`keyword-fallback`); load test with `npx autocannon` | p95 measured, fallback proven |
| 11–12 | Tune `SEMANTIC_MIN_SCORE`, `RRF_K`, text template; LLM query-understanding (see below) | architecture doc + numbers |

Stretch (Days 11–12, still free): use a local chat model (`ollama pull qwen2.5:3b`) to turn
"English thrillers suitable for kids" into `{ text: "thriller", language: "en", maturity: 1 }`
before searching — the first step toward conversational and agentic search.

## Moving to production

| POC piece | Goes to | Change in production |
|---|---|---|
| `workers/` + `indexing/` + `embeddings/` + `content.text.js` | **new service `ott-ai-indexer`** | new Kafka consumer group on the existing `content-invalidation` topic — payload already compatible |
| `indexes.js` vector mapping | ES cluster | new index next to the existing one (confirm the ES server is 8.x) |
| `search/semantic.service.js`, `hybrid.js`, routes | **search-api** | new route; candidate ids go through the **existing** `searchES` filter chain (replaces `access-filter.js`) |
| `public/index.html` | **web frontend** | `search-api.service.ts` + `search-header` toggle |
| `cms/` | — (not ported) | mediadetails-api already does this |
| mediadetails-api, admin-api, mobile/TV apps | — | no change for phase 1 |
