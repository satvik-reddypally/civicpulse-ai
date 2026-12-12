# CivicPulse AI

**Every report starts a public clock.** CivicPulse AI turns a photo of a civic problem (a pothole, a garbage pile, a burst pipe) into an accountable, public record: the AI identifies the issue, the system names the responsible department, sets a deadline, and then keeps score of whether that deadline was met.

Built for the *Civic Pulse, Digital Governance & Public Information* track, on the concept **Transparent Civic Grievance & Infrastructure Triage**.

> Live demo: https://civicpulse-ai-tau.vercel.app


## What it does

| For citizens | For accountability |
| --- | --- |
| Report with a photo and a map pin. No account needed. | Every report gets a deadline clock that turns to hazard stripes when overdue. |
| Describe it by typing or speaking, in 9 Indian languages. | A public ledger anyone can search, filter and download as CSV. |
| Get the result explained in your language, with text-to-speech. | A department scorecard: reports, overdue now, resolved on time. |
| A ready-to-send draft complaint letter for each report. | An authority console where officers acknowledge and resolve, with a public note. |
| Support reports that affect you. One vote per device. | Duplicate reports within 60 m are merged into one and add a supporter. |


## How a report is processed

```mermaid
flowchart LR
  A[Photo + pin + note] --> B[/api/triage/]
  B --> C[Live context<br/>OSM address and facilities within 500 m<br/>Open-Meteo weather<br/>CPCB air quality]
  C --> D[Gemini vision<br/>is it a real civic issue?<br/>category, severity, charter row]
  D --> E[Charter lookup in code<br/>department + SLA hours]
  E --> F[Urgency score 0-100<br/>severity + facilities + weather]
  F --> G{Same category<br/>within 60 m?}
  G -- yes --> H[Add a supporter<br/>to the existing report]
  G -- no --> I[Store photo, build complaint draft,<br/>save to Postgres]
  I --> J[Realtime ledger, map, SLA clock]
```

### Design decisions worth knowing

- **The model never decides the legal or administrative facts.** Gemini only classifies the photo and picks a row from a reference charter. The responsible department and the deadline are then looked up in `src/lib/sla-charter.ts`. The complaint letter is built from a template filled with measured facts (`src/lib/notice.ts`), so it cannot invent statutes or deadlines.
- **The urgency score is explainable.** Every point comes from one of three sources (visible severity, sensitive facilities within 500 m, weather), and the breakdown is shown on each report.
- **Citizen text is treated as untrusted.** It is stripped, length-capped and fenced inside the prompt to resist prompt injection.
- **Graceful degradation.** Geocoding falls back across three providers, every enrichment call has a timeout, and a failed enrichment never fails a report.
- **Honest empty state.** With an empty ledger the UI shows clearly labelled sample data, never fake data presented as real.

## Security and privacy

- Row-level security makes the database **read-only for the public key**. Every write goes through the API routes using a server-only service-role key.
- No accounts and no emails are collected. Support votes use a salted hash of a random device id.
- Rate limiting on reporting, supporting and the admin endpoint. Image type and size validation.
- The authority console is protected by a constant-time key check and is disabled unless `ADMIN_API_KEY` is set.
- Photos and locations are public by design. The report form warns users to avoid faces and number plates.

## Tech stack

Next.js (App Router) · React · TypeScript · Tailwind CSS v4 · Supabase (Postgres, Realtime, Storage) · Google Gemini · Leaflet · OpenStreetMap, Open-Meteo and data.gov.in APIs.

## Run it locally

```bash
git clone https://github.com/satvik-reddypally/civicpulse-ai.git
cd civicpulse-ai
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Put the project URL, anon key and **service-role key** in `.env.local`.
3. Add a `GEMINI_API_KEY` from Google AI Studio.
4. Optional: `ADMIN_API_KEY` to enable `/admin`, and `DATA_GOV_IN_API_KEY` for air-quality context.

### Upgrading an existing deployment

If your database was created with an earlier version, **in this order**:

1. Add `SUPABASE_SERVICE_ROLE_KEY` (and optionally `ADMIN_API_KEY`) to your hosting environment and redeploy.
2. Run `supabase/migrations/001_harden_existing.sql` in the Supabase SQL editor. It locks writes to the server, adds the vote table and removes reporter emails that older versions stored in the public `citizen_note` column.

## Project layout

```
src/app/page.tsx              Landing page, ledger, map and accountability
src/app/admin/page.tsx        Authority console
src/app/api/triage/           The agent pipeline
src/app/api/upvote/           One-vote-per-device support
src/app/api/admin/status/     Status updates (key protected)
src/lib/ai-agent.ts           Gemini call and prompt hardening
src/lib/sla-charter.ts        Departments and deadlines (edit this for your city)
src/lib/live-enrichment.ts    Geocoding, facilities, weather, air quality, scoring
src/lib/notice.ts             Complaint letter template
supabase/                     Schema and migration
```

## Known limitations and next steps

- Rate limits are in-memory, so they are per serverless instance. Use a shared store (for example Upstash Redis) for hard limits.
- Photos are public and are not blurred automatically. Face and number-plate blurring would be a sensible next step.
- Routing names a department but does not yet send the complaint. An email or WhatsApp hand-off to real department contacts is the natural extension.
- Deadlines are reference targets. Replace the charter with your municipality's published citizen charter.
