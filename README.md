# odps

## Shopee Thailand competitor scraper

This repository includes a Node.js + Playwright scraper that opens Shopee Thailand, searches for `宠物用品`, scrolls until up to 50 product cards are loaded, extracts product title, listed price, and visible sold/sales text, then exports the result to `competitor_data.xlsx`.

> Use this script responsibly. Confirm that your use complies with Shopee's terms, applicable law, and any robots or rate-limit requirements. The randomized waits and scrolling are intended to reduce request bursts and make the browser interaction less brittle, not to defeat access controls.

### Install

```bash
npm install
npx playwright install chromium
```

### Run

```bash
npm run scrape:shopee:th
```

The default output is `competitor_data.xlsx` in the repository root.

### Optional settings

```bash
SEARCH_TERM="宠物用品" TARGET_COUNT=50 OUTPUT_FILE="competitor_data.xlsx" HEADLESS=false npm run scrape:shopee:th
```

- `SEARCH_TERM`: search keyword, defaults to `宠物用品`.
- `TARGET_COUNT`: maximum number of products to export, defaults to `50`.
- `OUTPUT_FILE`: Excel file path, defaults to `competitor_data.xlsx`.
- `HEADLESS`: set to `false` to watch the browser while debugging.

### Notes

Shopee frequently changes its DOM and may localize card text. The `Historical Sales / Sold Text` column records the visible sold/sales line from the search result card when it is present; if Shopee does not show that line for a card, the cell may be blank.
