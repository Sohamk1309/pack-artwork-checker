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
cp ../.env.example .env      # then fill in GEMINI_API_KEY (and the rest later)
npm install
npm test                     # rule engine tests (no API key needed)
npm run batch                # checks data/artworks -> output/check_results.csv
npm run dev                  # API on http://localhost:5000
```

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
