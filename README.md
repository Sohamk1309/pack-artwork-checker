# Pack Artwork Checker

Checks product pack artwork against labelling rules before print, then takes each version through five human sign-offs (design lead, brand, regulatory, quality, print vendor) with a tamper-evident audit trail.

**Live:** https://pack-artwork-checker-j7x3.onrender.com
**Design decisions, cases handled, what I'd do next:** [BUILD_LOG.md](BUILD_LOG.md)
**Results for the 12 provided artworks:** [output/check_results.csv](output/check_results.csv)

Built for the Pilgrim AI Intern Build Challenge (Project 03). Stack: MongoDB, Express, React, Node, with Gemini vision for reading labels and Cloudinary for image storage.

## How checking works: the AI reads, our code judges

1. **Read:** the artwork image is sent to Gemini with a strict JSON schema. It only transcribes what is printed, letter for letter, including typos, and which panel each item is on.
2. **Judge:** a rule engine in plain JavaScript compares that reading with `data/rules.md` and `data/product_master.csv`. Every finding cites its rule and says where on the pack it is.
3. **One AI judgement:** rule 3.1 ("the same claim in different words") asks the AI, and only for claims that don't match an approved claim exactly.
4. **Only humans approve for print,** all five, in order.

## Run locally

Requires Node 20+ and a MongoDB connection string (Atlas free tier works).

```bash
cp .env.example server/.env          # fill in MongoDB, Gemini, JWT_SECRET, SEED_PASSWORD (Cloudinary optional locally)
npm run build                        # installs server + client, builds the React app
cd server
npm run seed                         # 8 products + the 7-person demo team
npm run seed-demo -- --local         # optional: demo artworks at every stage (drop --local when Cloudinary is set)
npm run dev                          # http://localhost:5050
```

Port 5050, not 5000: on macOS, AirPlay Receiver uses 5000.

### Useful scripts (in `server/`)

| Command | What it does |
|---|---|
| `npm test` | 80 unit tests: rule engine, locations, workflow, audit chain, AI fallback |
| `npm run batch` | Checks `data/artworks` and writes `output/check_results.csv` (add `-- --fresh` to re-read every image) |
| `npm run e2e` | 30 end-to-end checks of the review workflow against a running server |
| `npm run verify-audit` | Recomputes the audit hash chain |
| `npm run tamper-demo` | Edits an approval directly in the database, then shows the audit check catching it (`-- --undo` restores it) |
| `npm run show-check -- ART-0001` | What the AI read and what the rules found, per version |
| `npm run ping-gemini -- --image` | Times each Gemini model on a real label |
| `npm run reset-demo -- --yes` | Clears artworks, sign-offs and the audit trail (keeps users and products) |

## Deploy

`render.yaml` describes one Render web service: `npm run build`, then `npm start`. Express serves both the API and the built React app. Secrets are entered in Render's dashboard, never committed.

## Project layout

```
data/                     the challenge pack (rules, product master, artworks)
output/                   check_results.csv and the cached AI readings
server/src/
  services/extractor/     Gemini call, JSON schema, prompt, normalisation
  services/ruleEngine/    rule catalog, one file per group of checks, locate.js (where on the pack)
  services/workflow.js    the five-step sign-off rules (pure functions)
  services/auditChain.js  hash chain (pure functions); audit.js stores and verifies it
  services/artworkService.js  upload, new version, approve/reject (transactions)
  models/ routes/ middleware/
server/scripts/           batch, seed, demo, e2e, audit tools
server/tests/             node:test unit tests
client/src/               React app (pages/, components/)
```
