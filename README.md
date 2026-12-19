# Lê AÍ

**Entenda seus direitos. Proteja seu lar.** — Team K-MAP

A free, mobile-first web app in Brazilian Portuguese for residents of Perus (São Paulo). You photograph a contract, bill or notice, and Lê AÍ explains it in plain language: which passages deserve a careful look, what they could cost you, which official sources apply, and where to get free help (Procon-SP, Defensoria Pública, ANEEL…).

It gives **legal orientation, not legal advice**. The full product specification is in [`SPEC.md`](SPEC.md).

## How it works: the "AI sandwich"

1. **Pass 1 (Gemini, extraction only):** reads the photo and returns only facts that are visibly printed (type of document, CNPJ, interest rate, fees, penalties, verbatim quotes). Code then checks every field, including the CNPJ check digits and that each quote really appears in the document.
2. **Middle (deterministic code, no AI):** looks up the company on BrasilAPI (Receita Federal), the Banco Central average card interest rate, the curated legal sources, and consumer-complaint data. It then does the money math and computes a 0–100 attention score.
3. **Pass 2 (Gemini, plain Portuguese only):** rewrites the verified result for a 6th-grade reading level. A guard checks every field and replaces it with pre-written verified text if it uses verdict language, invents numbers, cites a source that isn't on the list, or adds an unofficial phone number or link.

If Gemini is unavailable, the whole pipeline still works with the pre-written texts.

## Guardrails (from SPEC.md)

- A disclaimer must be accepted before use, and a legal footer stays on every result screen.
- Never a verdict: clauses are labelled **"Vale revisar com atenção"** or **"Ponto de atenção"**, never "ilegal", "nulo" or "abusivo".
- Three separate source groups: legislation, official guidance, and consumer complaints. Complaint data always carries the required disclaimer.
- No microphone or speech input. The explanation can be read aloud with the browser's built-in voice.
- **Ephemeral privacy:** images are processed in memory only. Nothing is written to disk, logs or any database.
- $0 to run: Vercel Hobby, Google AI Studio free tier, free public Brazilian APIs, and bundled JSON data.

## Status

| Phase (SPEC §9) | State |
|---|---|
| 1. Dependencies, theme, types | Done |
| 2. Legal data and deterministic modules | Done |
| 3. Gemini passes and `/api/analyze-document` | Done, verified live with Gemini |
| 4. User interface | Not started (the home page is a placeholder) |
| 5. Final verification | Not started |

## Getting started

Requirements: Node.js 20.9 or newer (developed on Node 24).

```bash
npm ci
cp .env.example .env.local   # then add your free Gemini key
npm run dev                  # http://localhost:3000
```

`.env.local`:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Free key from [Google AI Studio](https://aistudio.google.com/apikey). Without it, the app runs in demo mode with the pre-written texts. |
| `GEMINI_MODEL` | Defaults to `gemini-3.5-flash-lite`. `gemini-2.5-flash` is closed to new API keys. |
| `NEXT_PUBLIC_USE_MOCK` | `true` forces demo mode (no Gemini calls). |

Try the API with one of the anonymized demo samples (`demo_music_contract`, `demo_store_card`, `demo_energy_solar`):

```bash
curl -X POST http://localhost:3000/api/analyze-document \
  -H "content-type: application/json" \
  -d '{"demoSampleId":"demo_store_card"}'
```

or upload a photo as `multipart/form-data` in the field `image` (JPEG, PNG, WEBP or HEIC, max 4 MB).

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm run lint
npm test            # Vitest: data integrity, risk engine, sources, guardrails, Gemini guard, API route
npm run build
```

## Project map

```
src/app/api/analyze-document/   the analysis endpoint (Pass 1 → deterministic middle → Pass 2)
src/lib/gemini.ts               the two Gemini passes, prompts, schemas, output sanitizer
src/lib/plainOrientation.ts     guard for Pass 2 + pre-written verified explanations
src/lib/riskEngine.ts           financial math and the 0–100 attention score
src/lib/sourceMatcher.ts        legal sources and consumer-complaint matching
src/lib/externalApis.ts         BrasilAPI (CNPJ) and Banco Central (SGS 25477) with caches and fallbacks
src/data/                       legal rules, complaints snapshot, case studies, local resources, demo samples
src/types/analysis.ts           shared types and pt-BR labels
tests/                          Vitest suites
```

The previous prototype ("Lê Pra Mim": Supabase accounts, server-side OCR) is kept on the `legacy/le-pra-mim` branch. It was replaced because it stored documents and wrote OCR files to disk, which SPEC.md forbids.
