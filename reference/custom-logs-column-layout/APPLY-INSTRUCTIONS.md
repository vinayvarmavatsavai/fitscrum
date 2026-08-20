# Custom Logs — Column Width Layout Patch

Apply these changes in your ARC Assistant project:

- `ClientApp/src/app/web-modules/custom-logs/custom-logs.component.html`
- `ClientApp/src/app/web-modules/custom-logs/custom-logs.component.scss`

## Unit grid (total 18.5)

| Column | Units | % of table |
|--------|-------|------------|
| # | 0.5 | ~2.7% |
| Agent Name, Start Time, End Time, Duration, Status, Tokens, GPT Model | 2 each | ~10.8% each |
| Payload / Response | 4 | ~21.6% |

## HTML

1. Add `<colgroup>` immediately inside `<table class="logs-table">` (see `colgroup-snippet.html`).
2. Ensure the Payload/Response header cell has class `io-header` and body cells use `io-cell` (see `table-cell-classes.html`).

## SCSS

Replace or merge the table section in `custom-logs.component.scss` with `table-column-layout.scss`.

## Fixes included

- Shrinks `#` column and removes excess gap before Agent Name
- Equal width for the seven middle columns
- Payload/Response gets double width (4 units vs 2)
- Prevents vertical letter-by-letter JSON rendering via `min-width`, `pre-wrap`, and `break-word`
- Expanded input/output stays inside column 9; other columns do not shift
