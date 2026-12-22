# E-Rechnung viewer and checker

Since 1 January 2025 every business in Germany has to accept e-invoices, but an XRechnung or ZUGFeRD file is XML that nobody can read: this tool shows it as a readable invoice and checks it in plain language, entirely in your browser.

Use it free at **https://hmsk.life/tools/e-rechnung/** (no signup, nothing is uploaded).

[![E-Rechnung viewer and checker: screenshot](https://hmsk.life/assets/images/tools/e-rechnung.png)](https://hmsk.life/tools/e-rechnung/)

## What it does

- Opens XRechnung in both syntaxes (UN/CEFACT CII and UBL 2.1 Invoice / CreditNote) and ZUGFeRD / Factur-X PDFs (finds the embedded XML: FlateDecode streams, object streams, uncompressed fallback).
- Shows seller, buyer, dates, Leitweg-ID / buyer reference, line items with unit names (UN/ECE Rec. 20), the VAT breakdown with each category explained (S, Z, E, AE, K, G, O, L, M), totals, payment details (formatted IBAN, BIC, Skonto) and notes. A print stylesheet gives a clean readable copy.
- Checks a subset of the EN 16931 business rules and the XRechnung 3.0 rules (BR-DE), plus extra plausibility checks (IBAN, German VAT ID and Leitweg-ID check digits, line arithmetic, dates). Every finding has an explanation and a fix, in English and German.

**This is a quick check, not the official validator.** There is no XML Schema validation and far fewer rules. For a binding result use the [KoSIT validator](https://github.com/itplr-kosit/validator).

## Quick start

No build step and no dependencies. Either open `public/index.html` directly in a browser, or serve the folder:

```sh
python3 -m http.server 8080 --directory public
# then open http://localhost:8080/  (try http://localhost:8080/?sample=pdf&lang=de)
```

Any static web server works. `public/config.js` sets the base URL for the links back to hmsk.life and an optional link strip.

## Tests

```sh
node --test tests/        # Node 18+, no npm install needed
```

The tests run the parser, the PDF extraction and the rules against the bundled samples. In Node a tiny test-only XML parser (`tests/mini-xml.js`) stands in for the browser's `DOMParser`.

Samples live in `public/samples/`. After changing them run `node tools/build-samples.js`, which rebuilds the sample PDF and `public/js/samples.js`. The two valid samples pass the official XRechnung 3.0.2 XSD and schematron; the PDF sample contains deliberate mistakes. All names, IDs and accounts in them are made up.

## Files

| Path | What |
|---|---|
| `public/js/xml.js` | Safety checks (no DTDs, size caps) and `DOMParser` to a plain tree |
| `public/js/parse.js` | CII and UBL to one invoice model (EN 16931 business terms) |
| `public/js/pdf.js` | Embedded XML from ZUGFeRD / Factur-X PDFs |
| `public/js/rules.js` | The checks and their texts (EN and DE) |
| `public/js/codes.js` | Code lists with names: document types, units, VAT categories, payment means |
| `public/js/app.js` | User interface |

Fonts: Newsreader and Public Sans (SIL Open Font License), self-hosted in `public/fonts/`; the shared hmsk.life look is in `public/letterpress.css`.

## License

MIT, see `LICENSE`. Not tax advice.

Made by Hafiz Muhammad Sharoz Khalid, [hmsk.life](https://hmsk.life/tools/e-rechnung/).
