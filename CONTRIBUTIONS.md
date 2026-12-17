# Contributions and Attribution

## Existing Project

ShopLedger predates the portfolio-preparation work documented here. The existing `package.json` identifies Rohit as the package author. Existing source comments credit Vikram for inventory/tax work and Neha for the printable accountant invoice. Those credits and the ISC license designation are preserved. This document does not claim that the current portfolio maintainer created the original application.

The source snapshot did not include Git history or a `LICENSE` file. Its package metadata declares ISC, so an ISC license text has been added with the author attribution present in the metadata. The exact original copyright holder and year could not be independently confirmed; verify them with the project owner before public publication.

## Codex-Assisted Contributions

The following work was requested and reviewed by the portfolio maintainer with Codex assistance:

- Aligned printable invoice totals with checkout pricing and added invoice characterization/parity tests.
- Added environment-based bearer-token protection for application APIs and invoice routes, and removed the source-coded admin key.
- Replaced customer-like names, contact values, GSTINs, payment references, and shop contact details in the checked-in demo data with synthetic values while retaining database fields, IDs, and relationships.
- Corrected settlement amount arithmetic, order validation, inventory boundary checks, cancellation stock restoration, and date filtering/sorting.
- Escaped dynamic browser-rendered values and added API input checks.
- Added built-in Node.js tests, setup/security documentation, an updated architecture diagram, and release-preparation materials.

These bullets describe changes made during the Codex-assisted work, not authorship of the pre-existing application. The current checkout has no `.git` history, so the complete origin and chronology of other changes cannot be verified here.
