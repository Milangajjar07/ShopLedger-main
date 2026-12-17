# Repository Guidelines

## Project Structure

ShopLedger is a CommonJS Node.js/Express demo. `server.js` mounts API routes and serves `public/`. Request handlers are in `routes/`; reusable calculations and storage are in `lib/`. The browser UI is `public/index.html`, `public/js/app.js`, and `public/css/style.css`. `config.js` contains demo shop/tax/coupon settings. `data/db.json` is synthetic seed data. `docs/architecture.svg` maps the current modules. Tests live in `test/`.

## Setup and Commands

- Use Node.js 24.10 or newer.
- Run `npm ci` to install the exact dependency tree from `package-lock.json`.
- Copy `.env.example` to `.env`, set a unique `SHOPLEDGER_ADMIN_TOKEN` of at least 32 characters, then run `npm start`.
- Open `http://127.0.0.1:3000`; synthetic demo reads are public. The server binds to localhost by default.
- Run `npm test` for the built-in `node:test` suite. Integration tests use a temporary database file, never `data/db.json`.

## Style and Module Boundaries

Follow the surrounding JavaScript: CommonJS modules, two-space indentation, semicolons, single quotes, and descriptive `camelCase` names. Keep HTTP validation in `routes/`, business rules in `lib/`, and browser behavior in `public/js/app.js`. Do not add dependencies without a clear need.

## Financial and Data Changes

Use `lib/pricing.js` as the checkout source of truth; invoice figures must agree with it. Add focused tests for tax slabs, coupons, rounding, inventory, and ledger changes. Validate quantities and identifiers at route boundaries. Keep test data synthetic and consistent across customer IDs, orders, settlements, and audit entries. Never commit `.env`, credentials, or real customer/payment records. For persistence tests set `SHOPLEDGER_DATA_FILE` to a temporary path.

## Security & Demo Access

Read-only demo APIs (products, coupons, orders, customers/settlements, dashboard, GST reconciliation, and pricing preview) intentionally return synthetic seed data without authentication. Keep order creation/cancellation, Khata settlement, full database export, and printable invoices behind `lib/auth.js`; attach middleware to privileged routes rather than globally blocking `/api`. Never embed the admin token in frontend files or URLs. Add tests covering anonymous reads and unauthorized writes, exports, and invoices together.

## Attribution and Reviews

Retain the author and contributor credits in `package.json` and source comments. See `CONTRIBUTIONS.md` for the documented distinction between the existing application and Codex-assisted changes. PRs should describe behavior, affected modules, tests run, data-schema effects, and screenshots for visible UI changes. Git history is not present in this checkout, so do not infer original commit conventions.
