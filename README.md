# Resume Tailor — public site

Anyone drops in a resume and a job posting; Claude returns a tailored resume and a
matching cover letter, rendered and ready to print as PDF.

```
site/
  index.html      the whole app - editor, renderer, file importers, print styles
  api/tailor.js   the only thing that holds the API key
  vercel.json     security headers
```

## Deploy

1. Push this folder to a GitHub repo.
2. On vercel.com: **Add New… → Project**, import the repo. Framework preset: **Other**.
   No build command, no output directory — `index.html` is served as-is and
   `api/tailor.js` becomes a function automatically.
3. **Settings → Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
   | `ALLOWED_ORIGIN` | `https://your-site.vercel.app` (add your custom domain too, comma-separated) |

4. Redeploy. Environment variables are only picked up by a fresh build.

`ALLOWED_ORIGIN` is what stops another website from pointing its own front end at
your generator and spending your credit. Set it as soon as you know the URL.

## What it costs you

Each generation is roughly **$0.03** on Claude Sonnet 5 — about 5K tokens in,
2.5K out. A hundred visitors is about $3; a thousand is about $30.

Set a hard ceiling you cannot exceed at **console.anthropic.com → Limits →
spend limit**. Do this before you share the link. Rate limiting reduces abuse;
a spend limit is the only thing that actually caps the bill.

## Abuse controls already in place

- **Input caps** — 24,000 characters each for the resume and the posting. This is
  the real cost ceiling: no single request can be huge.
- **Output cap** — `max_tokens` 8000.
- **Origin check** — requests from other sites are rejected once `ALLOWED_ORIGIN` is set.
- **Rate limit** — 6 runs per IP per hour.

The rate limiter is best-effort by default: it counts in memory, and Vercel runs
many isolates, so a determined abuser gets more than 6. To make it real, create a
free Upstash Redis database and add `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` — `api/tailor.js` picks them up automatically and needs
no code change.

## Privacy

Resumes are personal data — names, phone numbers, addresses, employment history.

- Files are parsed **in the visitor's browser**. The file itself is never uploaded.
- The extracted text goes to your function and straight on to Anthropic. It is not
  stored, and **nothing logs a request body**. Keep it that way: a `console.log` of
  the request in `api/tailor.js` would put strangers' personal data into your Vercel
  logs, where it would sit for as long as your log retention allows.
- Whatever the visitor types stays in their own browser's localStorage.

If you add analytics, don't let it capture form contents.

## The two modes

The same `index.html` works in both:

- **Hosted** (what visitors get) — calls `/api/tailor`. Your key, Sonnet 5, your bill.
- **Own key** — the link under the form reveals a key field and switches to calling
  Anthropic directly from the browser, with Opus 5 available. Nothing touches your
  key or your credit. Opening `index.html` as a local file selects this mode
  automatically, so it doubles as your personal offline builder.

## Parity between the two paths

Visitors and the owner-with-their-own-key get the **same tool**, deliberately. These
must stay identical in `api/tailor.js` and `index.html`:

| | Value |
|---|---|
| System prompt | identical text |
| Output schema | identical shape |
| `effort` | `high` |
| `max_tokens` | 16000 |
| Resume / posting caps | 24,000 characters each |
| Streaming | yes |
| Sampling params | none sent (they 400 on current models) |

**The one intended difference is the model.** Visitors run Claude Sonnet 5 (~$0.03 a
run, paid by the site). The own-key path defaults to Opus 5 and offers a picker,
because that user is paying for it. Everything shaping the *output* is the same; only
the tier differs.

`test-parity.mjs` enforces this by firing a real request down each path and comparing
the two request bodies on the wire — not the source text, which differs harmlessly in
formatting. If you change a limit or the prompt on one side, that test fails until you
change the other.

## Editing the prompt

The system prompt and JSON schema exist **twice** on purpose: in `api/tailor.js`
for hosted runs, and in `index.html` for own-key runs. The server cannot trust a
client-supplied prompt — that would let anyone use your key as a general-purpose
Claude. If you change one, change the other.

The prompt's central rule is that Claude may only use facts present in the source
resume, and must report anything the posting wants but the resume doesn't evidence
in a `gaps` list the page displays. Don't relax that: it is what keeps the tool
from writing plausible fiction onto someone's job application.
