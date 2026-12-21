# Build log: Pack Artwork Checker (Project 03)

**Live app:** https://pack-artwork-checker-j7x3.onrender.com (demo logins are in the portal's reviewer-access field)
**Required output:** [`output/check_results.csv`](output/check_results.csv)

---

## 1. The problem, in my words

A beauty brand prints millions of labels. If one goes out with the wrong MRP, a missing batch number or a claim like "cures hair fall", the whole run is scrapped, or worse, it reaches shelves and becomes a regulatory problem. Today the checking is people squinting at files sent over WhatsApp and email, and "who approved what" lives in chat history.

So there are really two problems:

1. **Is this artwork safe to print?** A reviewer needs to know within minutes, with every problem pointed out: what's wrong, where on the pack, and which rule it breaks.
2. **Can we trust the approval record?** Five people have to sign off in a fixed order, and nobody, including an admin, should be able to quietly change an approval afterwards.

**Who I designed for:** the five reviewers (design lead, brand, regulatory, quality, print vendor) and the designer who uploads. The main screen is built for a reviewer who opens a link and has to decide in one or two minutes: the proof and the problems side by side, where the job stands, and one place to approve or send back.

---

## 2. How it works

```mermaid
flowchart LR
    U[Designer uploads PNG/JPEG] --> API[Express API]
    API --> S[(Cloudinary<br/>image storage)]
    API --> DB[(MongoDB Atlas)]
    API -- background job --> G[Gemini vision<br/>reads the label]
    G -- JSON: what is printed --> R[Rule engine<br/>our code, 17 rules]
    R -- findings + rule + location --> DB
    REV[Reviewers] -- approve / send back --> API
    API --> W[Workflow state machine]
    W --> DB
    API --> A[Audit trail<br/>SHA-256 hash chain]
    A --> DB
    UI[React app] <--> API
```

**The key idea: the AI reads, our code judges.**

| Step | Who does it | Why |
|---|---|---|
| Read the label | Gemini vision, with a strict JSON schema and "copy exactly, never fix typos" | Reading text off an image is what AI is good at |
| Decide what's wrong | Plain JavaScript (`server/src/services/ruleEngine/`) | Same input gives the same verdict; every finding traces to a line of code and a rule number; rules change by editing code, not by hoping a prompt is followed |
| Say where it is | `locate.js` maps each finding to a panel and part of the label | The brief asks for "what's wrong and where" |
| "Same claim in other words" (rule 3.1) | The only AI judgement, and only for claims that don't match the approved list exactly | Paraphrase can't be checked with a word list |
| Approve for print | Only humans, all five, in order | The brief's hard limit |

**Data model (MongoDB):** `users`, `products` (from the product master), `artworks` (one pack design, with `currentVersion` and a single `readyVersion`), `versions` (file, SHA-256 fingerprint, AI reading, findings, workflow state), `decisions` (append-only), `auditevents` (append-only, hash-chained).

**Code layout:** routes are thin; the rules live in services (`workflow.js`, `artworkService.js`, `ruleEngine/`), so each rule has exactly one place in the code.

---

## 3. Key decisions

| Decision | Options I considered | What I chose and why |
|---|---|---|
| Stack | Python/FastAPI, MERN | **MERN** (Express, MongoDB, React). It's what I know best, and I have to explain and change the code live. |
| How to check labels | (a) ask the AI "is this label compliant?", (b) OCR plus regex, (c) AI extraction plus a rule engine | **(c).** (a) isn't repeatable or explainable. (b) is fragile on layout and can't judge claim meaning. (c) uses the AI only for reading. |
| Which AI model | gemini-2.5-flash, 3.5-flash, 3.6-flash, lite models | **gemini-3.5-flash-lite**, with a fallback list. I measured each model on a real label (`npm run ping-gemini`): the lite models read A01 identically to 3.5-flash (product, all 8 ingredients, MRP) in about 3.5 s instead of 20 s, and weren't overloaded. |
| Tamper-proof history | Trust the database; a separate audit DB; a hash chain | **Hash chain.** Each audit event stores `SHA-256(previous hash + its content)`. Editing or deleting any past event breaks the chain, and `GET /api/audit/verify` reports exactly which event. Approval records are also cross-checked against the chain. Decisions and audit events are append-only in the app (Mongoose hooks block updates and deletes). |
| Two people approving at once | Ignore it; locks; compare-and-set | **Compare-and-set** in a MongoDB transaction: a version only moves if it's still at the step the reviewer saw. The second click gets "someone else just acted". |
| Long AI check | Wait in the request; a job queue; in-process background task | **In-process background task**, with the UI polling. It's simple for this scale. If a check fails or the server restarts, "Check again" re-runs it. A real queue is a next step. |
| Approving despite findings | Block it; allow it silently | **Allow it with a required written reason.** Humans stay in charge, but overriding the check is a conscious, recorded act. |
| Which version is final | A flag per version | A single **`readyVersion`** field on the artwork, so "only one version ready to print" holds by construction. A new version doesn't replace the approved one until it is fully approved itself, so the product is never left without a printable artwork. |
| Deployment | Separate frontend and API hosts | **One Render service**: Express serves the built React app. One URL, no CORS, one deploy. Images go to Cloudinary, because Render's disk is wiped on every deploy. |

---

## 4. Cases handled

### From the brief (all 12 artworks; results in `output/check_results.csv`)

| Artwork | Found | Rule |
|---|---|---|
| A01, A08, A12 | No problems (no false alarms) | – |
| A02 | MRP Rs 499 vs master Rs 449 | 1.3 |
| A03 | Net quantity missing | 1.2 |
| A04 | "Cures hair fall", "100% guaranteed" | 3.2, 3.3 |
| A05 | Ascorbyl Glucoside missing from the ingredients | 1.11 |
| A06 | Batch number and expiry missing | 1.5, 1.7 |
| A07 | "Niacinamde" in the name and ingredients, "DIRECTONS" heading | 2.2 |
| A09 | "200 g" for an oil (liquids must be in ml) | 1.2 |
| A10 | Only "Marketed by": manufacturer, licence and customer care missing | 1.8–1.10 |
| A11 | MRP in tiny print, "Inclusive of all taxes" missing | 2.1, 1.4 |

I made my own answer key by reading all 13 images before writing any code, then checked the system against it: 19 findings, none missed, no false alarms.

**Workflow** (checked by `npm run e2e`, 30 automated checks against the running API): v1 is rejected with a comment, then v2 is uploaded and approved by all five in order; the uploader can't approve their own version; a designer can't approve at all; brand can't approve before the design lead; a rejection needs a comment; old versions can't be approved; you can't approve twice; history and timings are kept; blocked attempts are logged.

### Cases I found that the brief didn't mention
- **A typo counts once.** "Niacinamde" is a spelling error, not also a "product name mismatch" or a "missing ingredient".
- **Ingredients in the wrong order**, or an **extra ingredient** not in the master.
- **1 l equals 1000 ml**, so a unit conversion isn't reported as a mismatch.
- **Expiry on or before the manufacturing date.**
- **Manufacturer address without a 6-digit PIN code.**
- **Price printed without the word "MRP".**
- **Banned words outside the bullet points** (taglines, badges). Whole-word matching, so "pre**treat**ment" and "10%" aren't flagged.
- **"Clinically proven" is allowed** when it's an approved claim for that product.
- **Unknown product** (an unseen artwork whose name isn't in the master): presence checks still run, and the product can be detected from the printed name, even a misspelled one.
- **The AI service is down:** unknown claims become warnings for a human instead of passing silently; failed checks can be re-run.
- **Uploading the identical file as a "new version" is refused** (SHA-256 fingerprint).
- **A renamed non-image file is refused**, because the file's first bytes are checked, not just its extension.
- **A design lead's own upload** needs the *other* design lead (the demo team has two).
- **An approved version stays the print version** until its replacement is fully approved.
- **Two reviewers clicking at the same moment** can't both approve the same step.
- **Only one customer-care channel** (email or phone) is a warning, since the rule says "preferably both".

---

## 5. What didn't work, and where I had to correct the AI

I used Claude to help write the code and Gemini inside the product. Most of these came from running against real data, not from the tests.

1. **The model I started with was retired.** `gemini-2.5-flash` returned "no longer available to new users". Instead of hard-coding another name, I made the model configurable with a fallback list.
2. **Then the next model was overloaded.** `gemini-3.5-flash` returned 503s repeatedly, and the batch gave up after 3 retries. I changed the fallback to also move to the next model when one stays overloaded, added a 90-second timeout, and made the batch resumable (finished readings are cached).
3. **I stopped guessing and measured.** I wrote `npm run ping-gemini` to time every model on a real label. The lite models were about 6× faster and just as accurate, and 3.6-flash hit the free-tier quota. That data decided the model order.
4. **Gemini put the whole manufacturer block in the "name" field** on 6 of 13 labels, so my check reported "address missing" on correct labels. On two labels it even wrote commentary into the field ("Wait, let me just provide the exact string…"). **Fix:** ask the AI for less structure (copy the whole block verbatim), do the parsing in code, and cut off commentary. I added regression tests using Gemini's exact output.
5. **Gemini's by-eye size judgement contradicted its own measurement.** On A02_v2 it said the MRP was "smaller" than the ingredients while measuring it at 91% of their size, which is normal print. The end-to-end test caught this; the batch hadn't, because it reused a cached reading. **Fix:** the measured ratio decides (under 75% is an error), and the borderline zone becomes an advisory warning for a human.
6. **Mistakes in AI-written code that I caught and fixed:**
   - The first seed connected to MongoDB's default `test` database, which belonged to another project of mine on the same cluster. It wrote into that database and then failed on its unique index. I added an explicit database name, plus a cleanup script that removed only what the seed had added.
   - The default port 5000 is taken by macOS AirPlay, so the e2e test was talking to AirPlay and got an empty 403. Moved to 5050, and the test now checks `/api/health` first.
   - A debugging script used a Mongoose model without registering it.
   - An operator-precedence bug in one e2e assertion made it pass for the wrong reason.
   - **Found while testing the live site:** the app signed people out whenever the "who am I" request failed for any reason, including a cancelled request or the server still waking up on Render. A reviewer arriving at a sleeping server would have been thrown back to the login page. Now only a real 401 signs you out; anything else shows "Can't reach the server" with a retry, and the session is kept.

---

## 6. What's missing or fragile, and what I'd do next

- **The AI check runs inside the web server.** If the server restarts mid-check, the version stays "checking" until someone clicks "Check again". Next: a proper job queue (BullMQ, or Agenda on MongoDB) with automatic retries.
- **Font size is estimated from the image**, so rule 2.1 is the least certain check. Next: read sizes from the vector PDF instead of a flattened image.
- **Images only.** Real artwork is often a PDF or an AI file. Next: render PDF pages to images before checking.
- **"Where" means panel and section,** not a box on the image. Next: ask for bounding boxes and draw correction marks on the proof.
- **The hash chain can be rebuilt** by someone with full database write access who recomputes every hash. Next: publish the latest hash somewhere outside the database every day (an email to compliance, or write-once storage), so a rewrite no longer matches.
- **Login is email and a shared demo password.** Next: company single sign-on, password reset, and an admin screen for roles.
- **No email or Slack notifications** when it's your turn. Next: notify the next reviewer.
- **The Render free plan sleeps** after 15 minutes idle, so the first visit can take about 50 seconds. I keep it awake with a free uptime ping every 10 minutes.
- **The free Gemini tier has rate limits.** Heavy use needs a paid key; the code already retries and switches models.

---

## 7. Running cost

| Service | Plan | Cost |
|---|---|---|
| Render (API + web app) | Free | ₹0 |
| MongoDB Atlas | M0 free | ₹0 |
| Cloudinary (images) | Free | ₹0 |
| Gemini 3.5 Flash-Lite | Free tier for this demo | ₹0 |

**On a paid Gemini key:** Flash-Lite costs $0.30 per million input tokens and $2.50 per million output tokens. One check is roughly 3,000 input tokens (the image plus the prompt and schema) and up to 1,500 output tokens, so about **$0.005 (under ₹0.50) per check**. At 500 checks a month, including re-checks, that's about **$2.50 (around ₹210) a month**. The rule engine itself costs nothing to run; the claim judge only makes an extra AI call when a claim doesn't exactly match the approved list.

---

## Running it yourself

See [README.md](README.md). Useful commands, run in `server/`:

```bash
npm test                # 80 unit tests: rule engine, workflow, audit chain, AI fallback
npm run batch           # checks data/artworks -> output/check_results.csv
npm run e2e             # 30 end-to-end checks of the review workflow against a running API
npm run verify-audit    # recompute the hash chain
npm run tamper-demo     # edit an approval directly in the DB, then show it's caught
npm run show-check -- ART-0001   # what the AI read and what the rules found
```
