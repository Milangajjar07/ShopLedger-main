# ShopLedger

ShopLedger is an existing Node.js/Express point-of-sale demonstration for product sales, inventory, GST calculations, printable invoices, customer credit (Khata), and settlement tracking. The browser UI is served from `public/`; API handlers are under `routes/`; domain logic is in `lib/`; and the demo store is `data/db.json`.

## Attribution and License

This repository was created before the Codex-assisted portfolio work. The original package metadata credits **Rohit** as author, and existing source comments credit **Vikram** and **Neha** for specific contributions. Those notices are retained. Codex-assisted changes are listed in [CONTRIBUTIONS.md](CONTRIBUTIONS.md); they do not claim authorship of the original application. The package declares the ISC license; see [LICENSE](LICENSE).

## Requirements

- Node.js 24.10 or newer
- npm (included with Node.js)

## Local Setup

```powershell
npm ci
Copy-Item .env.example .env
```

Edit `.env` and set `SHOPLEDGER_ADMIN_TOKEN` to a unique value of at least 32 characters. Generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Paste the generated value into `.env`; do not commit that file. The example deliberately leaves the token blank, so protected API requests fail closed until you configure one.

Start the app:

```powershell
npm start
```

The start script loads `.env` when it exists and starts normally when it does not. Render supplies `PORT`; the server uses `HOST` when set and otherwise binds `0.0.0.0` for hosted access. Locally, `.env.example` sets `HOST=127.0.0.1`; open [http://127.0.0.1:3000](http://127.0.0.1:3000). Synthetic demo reads work without signing in. The UI asks for the admin token only when an admin-only action is requested. Order placement/cancellation, Khata settlements, full database export, and printable invoices remain protected; the token is kept in the browser session and is never embedded in frontend files or URLs. Exposing this app publicly requires HTTPS, network controls, and an explicit security review.

## Tests

```powershell
npm test
```

Tests use Node’s built-in `node:test` and `node:assert`; no test framework dependency is required. API tests start an in-process server and use a temporary JSON fixture. They do not read or write the checked-in demo database.

## Configuration and Demo Data

`config.js` contains synthetic shop details, GST slabs, and coupon rules. `data/db.json` contains synthetic products, customers, orders, settlements, and audit entries; IDs and ledger relationships are retained for a useful demo. Public reads expose this synthetic dataset, including customer and audit demo records. Do not replace these values with real customer, payment, GSTIN, phone, or shop data in a public copy.

Set `SHOPLEDGER_DATA_FILE` to use a different JSON database path; relative paths resolve from the repository root, regardless of the process working directory. The default store reads and rewrites one JSON file synchronously; it is suitable for a local single-process demo, not concurrent or multi-user production workloads. The admin token is a shared single-admin control, not individual accounts or role-based access. There is no PDF invoice endpoint; invoices are printable HTML.

## Public Release Checklist

- [x] Keep the original author, contributor comments, and ISC license metadata; document Codex-assisted work.
- [x] Use synthetic seed records; keep `.env` and local database copies out of Git.
- [x] Pin the reviewed direct dependency and commit `package-lock.json`.
- [x] Run `npm ci`, `npm test`, `npm audit`, and the documented local startup flow.
- [ ] Review the complete Git history for secrets and personal data before publishing; this extracted checkout has no `.git` history.
- [ ] Confirm the ISC copyright holder/year with the project owner; the source snapshot supplies the author name but no original `LICENSE` notice.
- [ ] Manually verify browser sign-in, order placement/cancellation, Khata settlement, and invoice printing in a clean browser.
- [ ] Confirm GitHub repository visibility, challenge attribution, screenshots, and release notes before any publication.
