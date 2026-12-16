# Screenshot tool

`screens.py` takes a picture of every screen on a phone and a desktop size, for comparing the design by eye. It is not
a test; the tests are the specs in `e2e/` (`pnpm e2e`). It needs Python with Playwright.

```bash
pnpm build && pnpm --filter @chezz/web preview --port 4173 &
python3 -u tools/e2e/screens.py   # writes docs/design/ (git-ignored)
```
