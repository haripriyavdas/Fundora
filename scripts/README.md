# scripts

Run with `npm run <name>`. Built in Phase 3–4 (see `docs/build-plan.md`); behaviour is specified in `docs/scheme-data.md`.

| Script | File | Does |
| --- | --- | --- |
| `validate-schemes` | `validate-schemes.ts` | Checks every `data/schemes/**/*.json` (skips `_*`) against `SchemeFileSchema`; errors fail, staleness warns |
| `check-scheme -- <file>` | `check-scheme.ts` | Runs `evaluate()` for one scheme against fixture profiles and prints the results |
| `seed [--dry-run]` | `seed.ts` | Upserts schemes by `id`, retires removed ones, bumps `dataVersion`; needs `MONGODB_URI` |
| `seed-presets [--dry-run]` | `seed-presets.ts` | Validates `data/presets.json`, embeds changed presets with Voyage, upserts `faq_presets`, creates `faq_vector_index`; needs `MONGODB_URI` and `VOYAGE_API_KEY` |
| `eval-presets` | `eval-presets.ts` | Runs reworded and off-topic questions against the seeded `faq_presets` and prints top-1 accuracy and scores; needs the full server `.env` |
| `import-sheet -- <csv>` | `import-sheet.ts` | Turns a Google Sheet CSV export into scheme JSON files, then validates them |

One-off data migrations go in `scripts/migrations/YYYY-MM-DD-<name>.ts`, must be safe to run twice, and support `--dry-run`.
