# Pack Artwork Checker

Checks product pack artwork against labelling rules before print, and tracks every version through a five-step human approval workflow with a tamper-evident audit trail.

Built for the Pilgrim AI Intern Build Challenge (Project 03). See `BUILD_LOG.md` for design decisions.

## How checking works

**AI reads, code judges.**

1. **Extract (Gemini vision):** the artwork image is sent to Gemini with a strict JSON schema. Gemini only transcribes what is printed, letter for letter, including typos.
2. **Check (rule engine, plain JavaScript):** deterministic checks compare that reading with `data/rules.md` and `data/product_master.csv`. Every finding cites its rule number.
3. **One AI judgement:** rule 3.1 ("same claim in different words") is the only check that asks the AI for an opinion, and only for claims that don't match an approved claim exactly.

## Run locally

```bash
cd server
cp ../.env.example .env      # fill in MongoDB, Gemini, Cloudinary, JWT_SECRET, SEED_PASSWORD
npm install
npm test                     # unit tests: rule engine, workflow, audit chain (no keys needed)
npm run batch                # checks data/artworks -> output/check_results.csv
npm run seed                 # loads products + the 7-person demo team into MongoDB
npm run dev                  # API on http://localhost:5000
npm run e2e                  # (second terminal) full review scenario against the running API
npm run verify-audit         # recompute the audit hash chain
```

## Review workflow

Design lead → Brand manager → Regulatory → Quality → Print vendor. A rejection needs a comment and sends the artwork back to design; a new version restarts at step 1; the uploader can't approve their own version; only one version can be ready to print. All rules live in `server/src/services/workflow.js`.

## Audit trail

Every action is an append-only event whose SHA-256 hash includes the previous event's hash. Editing or deleting any past event (or a decision record) breaks the chain, and `GET /api/audit/verify` shows exactly where. Try `npm run tamper-demo`.

## Project layout

```
data/                    the challenge pack (rules, product master, artworks)
output/                  check_results.csv + cached Gemini readings
server/src/
  services/extractor/    Gemini call, JSON schema, prompt, normalisation
  services/ruleEngine/   rule catalog + one file per group of checks
  services/claimJudge.js AI judgement for rule 3.1 only
  services/report.js     CSV export
server/scripts/runBatch.js
server/tests/            rule engine tests (node:test)
```
