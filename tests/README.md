# Tests

Tests for the main features. Run them before pushing to `dev`.

```bash
cd tests
npm install      # first time only
npm test
```

All green (`ℹ fail 0`) → safe to push. Anything red → the test name says what broke.

## What is tested

| File | What it checks |
|---|---|
| `backend/auth.test.js` | Register (funder, consultant, duplicate email), login (right/wrong password, wrong role, unknown email), `/me`, logout, tour progress |
| `backend/admin.test.js` | Admin-only routes refuse visitors and normal users, work for admins |
| `backend/layers.test.js` | Seed script fills all 8 layer tables, never duplicates, moves old `floodhotspots`; `/api/layers/:name` returns every layer, 404 for unknown, gzip |
| `backend/designCalculator.test.js` | Runoff for a known sub-catchment, every rain event, bad input refused |
| `frontend/tours.test.mjs` | Each role gets the right tour, tour content, "has the user finished it" |

## Your real database is never used

Each backend test file starts a temporary, empty MongoDB on this machine
(`mongodb-memory-server`) and deletes it afterwards. `helpers/setup.js` refuses
to run against anything that is not that local temporary database.
The first run downloads the MongoDB program once (about 70 MB).

## Other commands

```bash
npm run test:backend    # only the backend tests
npm run test:frontend   # only the frontend tests
```

## Adding a test

Copy the pattern of an existing file in `backend/` (API) or `frontend/` (plain JS helpers).
Backend files must end in `.test.js`, frontend files in `.test.mjs`.
