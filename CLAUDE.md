# context-mode — MANDATORY routing rules

You have context-mode MCP tools available. These rules are NOT optional — they protect your context window from flooding. A single unrouted command can dump 56 KB into context and waste the entire session.

## BLOCKED commands — do NOT attempt these

### curl / wget — BLOCKED
Any Bash command containing `curl` or `wget` is intercepted and replaced with an error message. Do NOT retry.
Instead use:
- `ctx_fetch_and_index(url, source)` to fetch and index web pages
- `ctx_execute(language: "javascript", code: "const r = await fetch(...)")` to run HTTP calls in sandbox

### Inline HTTP — BLOCKED
Any Bash command containing `fetch('http`, `requests.get(`, `requests.post(`, `http.get(`, or `http.request(` is intercepted and replaced with an error message. Do NOT retry with Bash.
Instead use:
- `ctx_execute(language, code)` to run HTTP calls in sandbox — only stdout enters context

### WebFetch — BLOCKED
WebFetch calls are denied entirely. The URL is extracted and you are told to use `ctx_fetch_and_index` instead.
Instead use:
- `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` to query the indexed content

## REDIRECTED tools — use sandbox equivalents

### Bash (>20 lines output)
Bash is ONLY for: `git`, `mkdir`, `rm`, `mv`, `cd`, `ls`, `npm install`, `pip install`, and other short-output commands.
For everything else, use:
- `ctx_batch_execute(commands, queries)` — run multiple commands + search in ONE call
- `ctx_execute(language: "shell", code: "...")` — run in sandbox, only stdout enters context

### Read (for analysis)
If you are reading a file to **Edit** it → Read is correct (Edit needs content in context).
If you are reading to **analyze, explore, or summarize** → use `ctx_execute_file(path, language, code)` instead. Only your printed summary enters context. The raw file content stays in the sandbox.

### Grep (large results)
Grep results can flood context. Use `ctx_execute(language: "shell", code: "grep ...")` to run searches in sandbox. Only your printed summary enters context.

## Tool selection hierarchy

1. **GATHER**: `ctx_batch_execute(commands, queries)` — Primary tool. Runs all commands, auto-indexes output, returns search results. ONE call replaces 30+ individual calls.
2. **FOLLOW-UP**: `ctx_search(queries: ["q1", "q2", ...])` — Query indexed content. Pass ALL questions as array in ONE call.
3. **PROCESSING**: `ctx_execute(language, code)` | `ctx_execute_file(path, language, code)` — Sandbox execution. Only stdout enters context.
4. **WEB**: `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` — Fetch, chunk, index, query. Raw HTML never enters context.
5. **INDEX**: `ctx_index(content, source)` — Store content in FTS5 knowledge base for later search.

## Subagent routing

When spawning subagents (Agent/Task tool), the routing block is automatically injected into their prompt. Bash-type subagents are upgraded to general-purpose so they have access to MCP tools. You do NOT need to manually instruct subagents about context-mode.

## Output constraints

- Keep responses under 500 words.
- Write artifacts (code, configs, PRDs) to FILES — never return them as inline text. Return only: file path + 1-line description.
- When indexing content, use descriptive source labels so others can `ctx_search(source: "label")` later.

## ctx commands

| Command | Action |
|---------|--------|
| `ctx stats` | Call the `ctx_stats` MCP tool and display the full output verbatim |
| `ctx doctor` | Call the `ctx_doctor` MCP tool, run the returned shell command, display as checklist |
| `ctx upgrade` | Call the `ctx_upgrade` MCP tool, run the returned shell command, display as checklist |

---

# Cloud sessions (Claude Code on the web, the desktop app's cloud, the phone)

The `actorrise` cloud environment carries the prod keys (Canberk, 2026-11-02), so a cloud
session reads and writes the real database, Stripe and RevenueCat, the same as the laptop.
Two rules hold there:

- **Never start the backend server** (`uvicorn`, `run.sh`, `npm run dev:backend` or anything that
  imports `app.main` and serves). It starts the prod schedulers: lifecycle emails, push
  notifications, Ghost Light reminders. A second copy sends everything twice. Scripts in
  `backend/scripts/` are fine; they do not start the schedulers.
- **The database is behind the API there.** A cloud session cannot connect to Postgres (web
  traffic only), so the loop's database scripts run through `backend/scripts/remote.py`, which
  calls `/api/loop/run` with `LOOP_TOKEN`. See `/checkup` step 0.
- **No memory files there.** What the laptop's memory knows is not in a cloud session. Who was
  written to is the `contact_log` table (`scripts/contact_log.py`), not a file, so the check
  before every email works the same in both places.
- **Yesterday is a table too.** `loop_snapshots` keeps each day's brief, money, RevenueCat,
  class-link joins and best move for 30 days (`scripts/loop_snapshot.py show|take|keep`), so
  "what moved" is a real comparison in the cloud. See `/checkup` step 0b.
- **"Is it in the library" works there too.** `scripts/library_check.py` (over `remote.py`)
  is the three-place check, read only, so a cloud run can verify and send search notes.
  When `/marketing-week` last ran is `loop_snapshot.py last marketing_week`, not a folder.

# One repo, one brand (2026-11-16)

ActorRise and Ghost Light became one brand, Ghost Light, live at ghostlight.actor (Canberk, 2026-11-16). The iOS app
moved into this repo with its history (`git subtree`) at **`apps/mobile/`**; the old
`canberkvarli/ghostlight` repo is archived (2026-11-16). 1.1.5, the first App Store build from this repo, went live 2026-11-17. Work on the app happens here now.
- The web stays at the repo root for now (Vercel's root directory is `.`). Moving it to
  `apps/web` needs Vercel's Root Directory changed in the same step, or prod stops building.
- `apps/mobile` has its own `package.json`, lockfile, tsconfig, tests and `CLAUDE.md`; run
  its commands from inside it (`npm run typecheck`, `npm test`). The web's tsconfig, eslint
  and vitest skip `apps/`, and a push that only touches `apps/` does not build Vercel.
- Both apps share one backend, one Supabase project and one `user_subscriptions` table.
- **The name and site live in one place:** `lib/brand.ts` (`BRAND.name`, `BRAND.domain`,
  `SITE_URL`) and `backend/app/core/brand.py` (`BRAND_NAME`, `site_url()`); email templates say
  `{{ brand }}`, Cue's prompt files `{brand}`. New copy never types the name or the domain.
  Typed by hand on purpose: the legal pages (`content.ts`), testimonials (real words), and
  Turkish strings with a suffix (Ghost Light’ta, ’ı, ’ın, ’a, ’tan, ’taki: never ’da/’dan).
  Never brand: `api.actorrise.com`, the `X-ActorRise-Locale` header, storage keys, bot names.
- **One tier, Plus (2026-11-16).** An App Store purchase grants Plus, the same Plus as Stripe
  (`RC_GRANT_TIER` in `api/webhooks.py`), so paying in either place unlocks both. The old app
  tier `monologues` stays on app rows until their next RENEWAL. The App Store price moves to
  the web's: **$12.99/mo, $99.99/yr** (was $9.99 and $59.99; Canberk sets it in App Store
  Connect, existing subscribers keep theirs), because a cheaper app door to the same Plus paid
  about half. Apple took 30% until he enrols in the Small Business Program (15%).

# Working rules (Canberk's standing decisions, for every session, cloud or laptop)

These lived only in the laptop's memory until 2026-11-03. A cloud session has no memory, so
they are here. When he gives a new standing rule, add it here, not to a memory file.

**Git and shipping**
- Solo developer. Never open a pull request. Commit and push to `main` without asking; delete
  merged branches. Work in a worktree off `origin/main`, never on someone else's branch.
- A push touching `backend/**` deploys the API on Render by itself. **Migrate before you push**:
  a model that names a column the database lacks makes every request 500 (a prod search outage,
  2026-07-23). Migrations are `backend/scripts/add_*.py`, `CREATE ... IF NOT EXISTS`, RLS on.
- Marketing pages (landing, pricing, for-teachers) need his go-ahead before they are pushed.
- **Vercel stays on Pro (2026-11-26, Canberk).** Hobby pauses the site at a cap instead of
  billing. It was down 11-20 to 11-22, and again from 11-25 after a downgrade: Hobby judges the
  whole billing period, Pro days included, and this site's month ran 1.1 to 3.3 times Hobby's
  caps (ISR writes 662K of 200K) while fitting inside Pro's included amounts. Never suggest
  Hobby again. Every site build throws the ISR cache away, so, to keep usage low,
  `scripts/vercel-ignore-build.sh` builds main at most once a day: site changes pushed
  within 24 hours of the last build wait for the next push after it. Put `[deploy]` in the
  commit message only for a fix that cannot wait. Image optimization is off
  (`unoptimized` in `next.config.ts`).
  Preview deployments are off in the Vercel project (2026-11-25), so only `main` builds.
- Run the full backend suite before pushing: `cd backend && .venv/bin/python -m pytest tests/ -q`.

**The database**
- Supabase free tier, 500 MB cap. Since 2026-11-03 `monologues.embedding_vector` is
  **`halfvec(1536)`** with a `halfvec_cosine_ops` HNSW index (CAN-20, Canberk's go-ahead): 476 →
  322 MB, and 8 test searches returned the same top 20 in the same order as full precision.
  The model still declares `Vector(1536)` on purpose (see the comment in `models/actor.py`);
  Postgres casts vector → halfvec implicitly, so queries need nothing. Any index rebuild must
  use `halfvec_cosine_ops`. Do not re-embed at a smaller dimension. A hidden row usually carries
  no embedding; un-hiding goes through `unhide()` (`services/monologue_visibility.py`), which
  re-embeds it if the vector is missing.
- **Turkish is on the web again (2026-11-25, Canberk: "I do want them to at least work on the
  scenepartner").** `TURKISH_ON_WEB = true` in `lib/i18n/locale.ts` (it was false from
  2026-11-03 to 11-25). A visitor with a Turkish browser, Turkish time or a saved `tr` choice
  gets the Turkish UI, and the EN/TR switch is drawn. The Turkish library is thin (Hamlet's
  monologues and a couple of scenes), so for a Turkish actor the web is mainly ScenePartner on
  their own script, rehearsed in Turkish. Ghost Light (`apps/mobile`) has Turkish too.
- **Emails follow the actor's UI language (2026-11-26).** `users.ui_language` ("en"/"tr") is
  recorded on GET /api/auth/me from `X-ActorRise-Locale` (web and iOS). The automatic emails
  (welcome, day 3/10, saved piece, the two price-look emails, audition reminders) have Turkish
  versions in `templates/tr/` and `emails/*/tr/`, picked by `services/ui_language.email_language()`.
  New actor email: write the Turkish one too. No automatic email names what the actor searched
  or saved, in either language (Canberk, 2026-11-26): day 3/10 and the saved-piece reminder say
  "a monologue you saved" and link to the library, never the piece.
- **Language gate (CAN-19).** The UI language picks the library, everywhere: the Turkish UI
  (`X-ActorRise-Locale: tr`, sent by `lib/api.ts`) is served **Turkish only**, everything else
  **English only** (Canberk, 2026-11-03: "no Turkish actor can do English pieces; they have to
  change the UI first", and "ScenePartner too, the community library too, everything").
  The rule lives in `services/library_language.py`: a middleware sets the request's language,
  and `exclude_hidden()` / `language_clause()` / `language_hides()` (`services/search/semantic_search.py`)
  plus `play_id_clause()` / `script_clause()` follow it. No header or no request (iOS, crawlers,
  emails, push, schedulers) is English. New code that lists monologues, scenes or scripts must
  go through these; code that must stay English whatever the UI passes `DEFAULT_LANGUAGES`
  (the public library count does). The actor's own things are never filtered (uploads, saves,
  class shelf, anything opened by link). Uploads are marked Turkish from their text by a Play
  `before_insert` hook. Any cache of library results must key on the language.
- Prod reads: `engine.connect().execution_options(postgresql_readonly=True)`. The pooler ignores
  the read-only startup option. Any other prod write: ask him first, except `class_link.py`,
  `grant_comp.py`, `opt_out.py` and `contact_log.py add`, which are yours to run.
- A second DB connection inside a request jams the pool: use `SideSessionLocal`.
- `monologues.word_count` and `estimated_duration_seconds` are stored: after editing `text`,
  run `scripts/resync_word_counts.py`.
- New monologues come in through `services/data_ingestion/pipeline.py::ingest_play()` only.
  **One exception, Turkish translations (CAN-21):** these come from scanned books whose OCR has
  to be proofread against the page images first, so they go in through
  `scripts/build_turkish_import.py` (analysis, embedding and segments from the same services;
  `--upload` writes through Supabase REST, which a cloud session can reach). Rules for it:
  the translator must have died more than 70 years ago (FSEK art. 27) and the edition must
  credit no modern editor; plays get `language='tr'` and `translator`; every monologue goes in
  as `review_status='pending'` **with** its embedding, and Canberk approves each one in
  `/admin/monologues/review` after reading it as a native speaker. First run: Orhan Burian's
  Hamlet, play 3490, monologues 44138–44161.
  **Contemporary plays (2026-11-05, Canberk):** copyrighted plays come in as text, not
  metadata only: one monologue per row, at most 400 words, `copyrighted` / `fair_use`,
  playwright credit and a `source_url` to the play, never the full script. Written permission
  makes it `licensed`. A takedown request is honoured the same day. See
  `backend/scripts/CONTEMPORARY_SOURCES.md`.
  A film or TV reference row goes in only if that film yields pieces, never just the metadata.
  Never host film or TV scene text publicly.
- "Not in the library" needs three places checked: `plays.title`, `monologues.title`,
  `monologues.character_name`. A substring hit on a character name is not the title.

**Money**
- Stripe `active` is not paid. Paid is an `invoice.paid` with an amount. A comp is a
  `user_subscriptions` row with no `stripe_subscription_id`. App money: `revenuecat_report.py`
  is the truth, not the webhook rows.
- Revenue is the goal (2026-10-29): every free thing gets an end and a paid next step.
- No money for placement, ever: no ads, sponsorships, listings or affiliate fees.
- Ghost Light pricing: change one thing at a time and read it before the next.

**People and email** (on top of the marketing sections below)
- Never write a name, email address, EIN, phone or street address into a committed file.
  `docs/metrics/user-voice.md` gets quotes with no name and no address.
- Never write to `ActorRise_Outreach_Tracker.xlsx`; reading it is fine.
- Students are 13 and up. No middle-school outreach.
- **No email until they reply (Canberk, 2027-01-02).** If the last message on a thread is his, nothing new is drafted to that person: no price ask, no check-in, no "before your access ends". This overrides the checkup's comp-ending check-in. The one exception is the single chase after a first cold email to an organization. (A third email back to back to the Gilroy teacher: "why am I sending emails to ppl if they haven't replied".)
- No social posts and no drafted X or Instagram copy unless he asks. Videos go through
  TryPost, which he schedules himself: never post or schedule there. The daily video routine
  is fed only through `CONTEXT.md` on the `content-engine` branch; do not edit the routine.

**The product**
- UI: only clickable things are rounded; tags and badges are sharp. Minimal cards, less text.
  The typewriter font is for monologue text only; UI chrome is sans. Brand orange is
  theme-dependent: use the `primary` tokens, never the hex. Fonts are local (`next/font/local`),
  never Google.
- A monologue run starts on the actor's first line: no "hear it read first" step.
- Admin dashboards leave staff out (`services/admin_filters.test_user_filter`).
- Keep ScenePartner, voice and `/practice` work in its own session; it is the riskiest code.
- **Cue has to be up to date always (Canberk, 2026-12-15).** Cue knows only
  `backend/app/services/cue/facts.md` and its tools. A change that alters what an actor can do,
  where something is, what is free or paid, a trial, a language, or the app updates `facts.md`
  in the same commit. On 2026-12-14 Cue could not say how to change the language, three weeks
  after Turkish came back to the web. The daily checkup fills any hole a handoff shows.

# Answers go in the chat, not in report files

Canberk, 2026-10-23: research, findings, designs and recommendations go straight
into the chat reply. Do not write them to a report or markdown file (scratchpad
reports, docs/superpowers/specs, research .md files) and point him at a path. This
overrides the "write artifacts to FILES" output rule above and the brainstorming
skill's spec-doc step. Code, configs and anything the app itself reads are still
files. A subagent may write its notes wherever it likes, but what it found is told
to him here, in full enough that he never has to open the file.

# Ghost Light Marketing Mode (ActorRise until 2026-11-16)

Ghost Light is a solo project by **Canberk** (founder + working actor). When Canberk asks for marketing help — user acquisition, emails to users, social posts, launch copy, founder updates, growth ideas — invoke the `marketing` skill. Sub-skills: `draft-actorrise-email`, `write-actor-social-post`.

Trigger phrases that mean "go into marketing mode" and invoke the `marketing` skill:
- `/marketing` (treat as direct invocation)
- "marketing", "draft an email to users", "email about X", "write a post", "tweet about X", "instagram caption", "how do we get more actors", "promote X", "announce Y", "founder update"

## Non-negotiable voice rules (apply to ALL marketing output)

1. **First person singular only.** "I", "me", "my". NEVER "we", "our", "us", or "the Ghost Light team".
2. **No dashes.** No em dash (—), en dash (–), or long hyphen. Use commas, periods, or rewrite. They look AI-generated.
3. **Sign off as `Canberk`** in emails. Never "The Ghost Light Team".
4. **Tone:** Casual, warm, direct, like texting a friend who's also an actor. No corporate phrases ("excited to announce", "leverage", "unlock", "revolutionize", "game-changer").
5. **No emojis** unless Canberk explicitly asks.
6. **Audience:** working/aspiring actors, peer-to-peer not CEO-to-customer.

Reference example of Canberk's actual voice: user memory `email-voice.md`.

## Opt-out requirement (current-user emails)

Any marketing email sent to a LIST of existing platform users (through `/admin/emails`, not cold outreach) must include a plain reply-to-opt-out option in the body or sign-off, not just the unsubscribe link. Reason: some people would rather tell a human than click a form, and a reply keeps the conversation open. (The original reason, the /unsubscribe page's "Other" reason having no free-text field, was fixed in commit 40baad8c on 2026-08-19 and is live: the page now shows a comment box for every reason and forwards it to canberk@actorrise.com via POST /unsubscribe-feedback. Verified 2026-09-16, do not re-fix.)

Standard line, place near the sign-off:
"reply UNSUBSCRIBE and I'll take you off the list, no hard feelings"

NOT on a personal note to ONE user (the daily loop's hand-written notes about what that person did, sent from Gmail). Canberk, 2026-09-30: the line made a personal note read like a campaign. Those end on `Canberk`, full stop. `voice_check.py --kind note` flags the line if it sneaks in. Same exception as the two triggered emails.

Turkish emails say **ÇIK** for the same thing ("çıkmak istersen ÇIK yaz"): a ÇIK reply is an UNSUBSCRIBE.

If a user replies UNSUBSCRIBE (or otherwise asks to stop), file it right away: `cd backend && uv run python scripts/opt_out.py <address> "OPT-OUT: <what they replied to, date>"`. It adds them to `email_do_not_contact` AND turns `marketing_opt_in` off. Since 2026-09-30 the unsubscribe link under every automated email does exactly the same by itself (`app/services/email/opt_out.py`), so both ways of saying stop land in both places, and the resubscribe link lifts an `OPT-OUT:` row again (never a `BOUNCE:` or a payer's row). Keep the unsubscribe link too, this is in addition to it, not a replacement.

## Trial-link CTA (dramatic one-word ask)

No coupon codes. FOUNDER3 is retired as of 2026-07-22. Actors just use the Stripe link: Plus membership, $99 a year, charged the day they check out. No trial since 2026-12-06 (3 days from 11-24, 2 weeks before that), matching the web, which has had no trial since 12-02. Do NOT offer or reference FOUNDER3 or any coupon in new drafts.

INDIVIDUAL ACTORS ONLY (corrected 2026-09-02): the CURTAIN CTA is for **individual actors** — current platform users and individual actor signups. When offering them the trial, close with a short, theatrical, one-word reply CTA instead of a generic "happy to answer questions" line: "If you want in, reply CURTAIN and I'll send you the link." One-word replies convert fastest with that audience, so keep the CTA to a single word.

NEVER use CURTAIN in organizational outreach — theaters, studios, acting coaches, schools, chapters, libraries. Writing to an org is a peer-to-peer marketing email, not a signup funnel. It should read personal and warm, land the offer plainly, and end like one working theater person writing to another. Give the next step directly ("reply and I'll set your actors up", "tell me how many and I'll sort it") instead of asking a stranger to learn a code word. Supporting data as of 2026-09-02: across every batch sent to orgs, not one recipient has ever replied CURTAIN, while every actual conversion came from a plain human exchange.

FIRST-TOUCH ONLY (added 2026-08-19): even for individual actors, the CURTAIN CTA belongs ONLY in a first-touch email. NEVER use it mid-conversation (a reply on an existing thread, an inbound lead, or anyone already talking with Canberk). In an ongoing conversation, just make the offer plainly and give the next step directly, no CURTAIN line.

Plus link (base), no trial, since 2026-12-06: https://buy.stripe.com/eVqbJ30Haebs4xu2Bv6g804

CHECK THE LINK BEFORE SENDING. Only the first one below is live; copy that sends it promises no free days:
- `eVqbJ30Haebs4xu2Bv6g804` — Plus $99/yr, **no trial**, charged at checkout (made 2026-12-06, Canberk: "do that too"). This is the one to send.
- `aFa28t0Ha5EWggcb816g803` — Plus $99/yr, **3-day** trial. Sent 2026-11-24 to 12-06; DEACTIVATED in Stripe 2026-12-06, it no longer opens.
- `00w8wR4Xqd7o7JGa3X6g802` — Plus $99/yr, **14-day** trial. The one sent until 2026-11-24; DEACTIVATED in Stripe 2026-11-24, it no longer opens.
- `00w6oJgG8gjAaVSgsl6g801` — Plus $99/yr, **90-day** trial. Older founder-era link; DEACTIVATED in Stripe 2026-11-25.
- `28EbJ30Had7o1li8ZT6g800` — Pro $199/yr, **90-day** trial. DEACTIVATED in Stripe 2026-11-25.

THE IN-APP TRIAL IS NOT 2 WEEKS (changed 2026-09-29, shortened 2026-11-16 and 2026-11-24). Inside the product the trial is **3 days for everyone, card on file** (Canberk, 2026-11-24: "i need money and need ppl to hit it for sure"; it was 3 days or a week for a finished scene from 11-16, a week or two before). The iOS app's App Store intro offer is 3 days free too (set by Canberk in App Store Connect 2026-11-26, 175 countries, no end date; it was 1 week). **Since 2026-12-02 there is no trial on the web at all: checkout charges the first day; the app keeps its 3 days** ("we are a premium app, we already give free stuff"). `BASE_TRIAL_DAYS = 0`; the web prints "Get Plus" and the price, and the two trial emails (`checkout_abandoned`, `paywall_seen_no_trial`) select nobody while it is 0. The week of 3-day web trials before it (11-24 to 12-01) had 0 checkouts and 0 trials. The three-day taste at the first read wall (`services/taste.py`, no card) is a wall, not this trial, and still runs. The server decides (`backend/app/services/trial_length.py`) and every surface prints what `/api/subscriptions/me` returns as `trial_days`. It rolls into Plus monthly at $12. So:
- The Stripe link above has no trial since 2026-12-06, and copy that sends it names the price, never free days.
- Copy that sends someone into the app (`ghostlight.actor/trial`, a wall, an ask) must NOT promise a length by hand. The triggered emails fill `{span}` per person for this reason.
- The email link matches the web since 2026-12-06: neither has a trial. The app keeps its 3 days.

Automated emails to people who looked at a price live in `backend/emails/lifecycle/*.txt` and send from `backend/app/services/email/triggered.py`. There are two: `checkout_abandoned` and `paywall_seen_no_trial`. They are OFF until the "Triggered emails" switch in `/admin/emails` is turned on. `/checkup` is the daily run that reads the funnel and the inbox and leaves drafts; it never sends.

Two decisions about those, both Canberk's, 2026-09-29. Do not undo either without being asked:
- **No email about a trial ending.** Not a heads-up before the card is charged, not a question after a trial lapses. Both were written and he removed both.
- **No reply-UNSUBSCRIBE line on the triggered emails.** They end on `canberk`. This is the one exception to the Opt-out requirement above, which still holds for every other email to current users. The unsubscribe link under the letter stays.

PREFILLED-EMAIL RULE (critical, do not skip): when someone replies CURTAIN, send them the link with their email appended as `?prefilled_email=<their address>`, using the exact address they replied from (that is their Ghost Light account email). Example: https://buy.stripe.com/eVqbJ30Haebs4xu2Bv6g804?prefilled_email=<their address> . The webhook grants Plus by matching the checkout email to their Ghost Light account, so a prefilled link makes the match automatic. Never send the bare base link to a specific person, and do not embed the link in cold outreach (only send after a CURTAIN reply).

Note: CURTAIN is now the trial SIGN-UP word only. Marketing/re-engagement opt-outs use a separate, plain word: UNSUBSCRIBE (see the Opt-out requirement section above). The two no longer overlap, so a CURTAIN reply always means "sign me up for the trial" and an UNSUBSCRIBE reply always means "take me off the list." No context-guessing needed. (Changed 2026-08-17: opt-out was previously also CURTAIN, which was too appealing and got over-used.)

## Gmail-connector link wrapping (verified 2026-09-18)

The Gmail MCP `create_draft` tool rewrites EVERY URL at draft-creation time into a
`https://www.google.com/url?q=...&source=gmail&ust=...&sa=E` redirect. Tested and
confirmed: `<a href>` in htmlBody, a bare `https://ghostlight.actor` in body, and even
the plain text `ghostlight.actor` (auto-linked, and as http) all get wrapped. This is
NOT the template and NOT Gmail's web UI; the wrapper is already in the stored draft
(ust = creation time + 24h). Every nudge sent from a connector-made draft since at
least 2026-09-01 went out with wrapped links.

Workaround that produces a clean draft: pass `htmlBody` ONLY (no `body`), and write
the domain as `ghostlight<span>.</span>actor` so nothing is auto-linked. The recipient
sees plain "ghostlight.actor" text with no link. If a real clickable link is needed,
leave it out of the draft and have Canberk insert it in Gmail before sending (links
added in the Gmail UI are not wrapped). Never put a URL of any kind in `body`.

## Educators & students free-access offer (added 2026-08-19)

Educators, teachers, coaches, teaching artists, and their students do NOT get the Stripe trial and do NOT get the CURTAIN CTA. They get free Plus directly. The mechanism to give in emails:

1. They sign up at https://ghostlight.actor (free to start).
2. They email canberk@actorrise.com the address they signed up with.
3. Canberk manually upgrades that account, on him.

DURATIONS (revised 2026-09-05, replaces the old flat "3 months" — do NOT promise
three months in new drafts):
- **Educators: 1 month**, with the door left open. Always say the extension is
  there for the asking ("need longer? just say so and I'll push it out").
- **Students: 2 weeks to try, or 1 month.** Either is fine, pick by context; a
  whole class coming in together reads better on the same month so the dates
  don't scatter.

STUDENTS COME THROUGH THEIR TEACHER (added 2026-09-05). Do not run a student
signup drive and do not email students directly to offer this. The teacher
reaches out with their students' addresses and Canberk grants them in a batch.
Reason: the one email blast straight to students went badly (2026-09-04, seven
NMU actors, an unsubscribe inside two minutes), while the teacher route worked
first try — Stephanie DeYoung at Del Norte replied inside five hours and offered
to collect her class list. So in educator emails, always include the "send me
your students' emails and I'll do the same for them" line. That line IS the
student funnel.

CLASS LINKS replace the class list (2026-10-16). Once a teacher has said yes,
make them a link (`cd backend && uv run python scripts/class_link.py make
<teacher email> --code <school-firstname> --label <first name> --school <short
school>`) and send it in the reply: every student who signs up through
ghostlight.actor/join/<code> is on the student month by themselves, no addresses
to collect. A teacher who already has comped Plus gets their link in the
follow-up or check-in. The FIRST email to a teacher still carries no link: it
offers Plus and asks for a reply. The Gmail connector wraps URLs, so the link is
written out and highlighted instead, `<span style="background-color:#fff2a8;font-weight:bold;padding:2px 4px">ghostlight<span>.</span>actor/join/<code></span>` (Canberk, 2026-10-25: he does not want to
paste them by hand). It reads as text, not a link. `class_link.py list` shows who joined.
Ticking "student" at signup gives nobody anything, on purpose.

STUDENTS ARE 13 AND UP (2026-10-29). The privacy policy says Ghost Light is for 13 and
older, with students 13 to 17 using it through their teacher (section 11, and section 12
on what teachers see). US law (COPPA) puts real rules on accounts for under-13s, so: never
offer the class link or student Plus for a class under 13, and when a teacher's program
includes younger students (a middle school, a grade 6 to 12 drama club), say plainly the
student side is for 13 and up for now. The teacher's own Plus is fine. No middle-school
outreach until Canberk has talked to a lawyer.

Frame it as a gift, not a discount ("I don't run a discount, I just give it to you free"). This replaces any "reply CURTAIN" language for educator/student contexts. Prefer it over the trial whenever the audience is educators or students.

In the admin, `/admin/users/<id>` → Grant comp membership has one-tap presets for
all three (Educator · 1 month, Student · 2 weeks, Student · 1 month). Each sets
the tier, the duration AND the account_type together, so use those rather than
setting the fields by hand.

## Brand

- Primary `#CB4B00`, hover `#B03000`
- Domain: ghostlight.actor (actorrise.com 301-redirects there; email is still @actorrise.com)
- IG: @canberk.varli | X: @canberkvarli | Email: canberk@actorrise.com

## Never autonomously

- Send an email
  No exceptions since 2026-11-20. The daily search note ("I saw you searched X, here's what is
  in the library"), which the loop used to send itself from 2026-10-03, is retired. Canberk,
  2026-11-20: it reads as being watched ("ppl might be like oh is he watching me"). Nothing that
  quotes what one person searched, saved or opened goes to them, as a send or a draft. The
  daily outreach is drafts only, and it looks for money and users: teachers, schools, districts
  and programs, and actors told about the Ghost Light app. The school prices are the
  pricing page's (Canberk, 2026-11-22, "yes use the prices"): **Classroom $249 a year** (one
  teacher, up to 40 students), **Program $499 a year** (one school, up to 150), a quote for a
  district or studio. A draft names them only to a teacher whose class is already on it.
- Post to social
- Push marketing-page commits
- Make up testimonials, user quotes, or stats

Always draft → show Canberk → he approves → he sends/posts.
