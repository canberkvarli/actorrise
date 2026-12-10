import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from app.api.account import router as account_router
from app.api.admin.feedback import router as admin_feedback_router
from app.api.admin.cue import router as admin_cue_router
from app.api.admin.film_tv import router as admin_film_tv_router
from app.api.admin.monologues import router as admin_monologues_router
from app.api.admin.stats import router as admin_stats_router
from app.api.admin.emails import router as admin_emails_router
from app.api.admin.ghostlight import router as admin_ghostlight_router
from app.api.admin.founding_actors import router as admin_founding_actors_router
from app.api.admin.searches import router as admin_searches_router
from app.api.admin.stripe_revenue import router as admin_stripe_revenue_router
from app.api.admin.sessions import router as admin_sessions_router
from app.api.admin.users import router as admin_users_router
from app.api.admin.organizations import router as admin_organizations_router
from app.api.partners import router as partners_router
from app.api.shelf import router as shelf_router
from app.api.book import router as book_router
from app.api.practice import router as practice_router
from app.api.push import router as push_router
from app.api.admin.pulse import router as admin_pulse_router
from app.api.admin.auditions import router as admin_auditions_router
from app.api.audition import router as audition_router
from app.api.auditions import router as auditions_router
from app.api.class_links import router as class_links_router
from app.api.class_shelf import router as class_shelf_router
from app.api.community import router as community_router
from app.api.monologue_work import router as monologue_work_router
from app.api.studio import router as studio_router
from app.api.auth import router as auth_router
from app.api.tapes import router as tapes_router
from app.api.contact import router as contact_router
from app.api.feedback import router as feedback_router
from app.api.cue import router as cue_router
from app.api.film_tv import router as film_tv_router
from app.api.founding_actors import router as founding_actors_router
from app.api.monologues import router as monologues_router
from app.api.pricing import router as pricing_router
from app.api.profile import router as profile_router
from app.api.resume import router as resume_router
from app.api.public import router as public_router
from app.api.scenes import router as scenes_router
from app.api.rehearsal import router as rehearsal_router
from app.api.speech import router as speech_router
from app.api.scripts import router as scripts_router
from app.api.subscriptions import router as subscriptions_router
from app.api.tracking import router as tracking_router
from app.api.events import router as events_router
from app.api.webhooks import router as webhooks_router
from app.api.loop_bridge import router as loop_bridge_router
from app.core.config import settings
from app.core.database import Base, engine
from app.core.seed import ensure_pricing_tiers
from app.models.feedback import ResultFeedback  # noqa: F401; register with Base for create_all
from app.models.moderation import (  # noqa: F401; register with Base for create_all
    ModerationLog, MonologueSubmission)
from app.models.tape import UserTape  # noqa: F401; register with Base for create_all
from app.models.audition_usage import AuditionFeedbackUsage  # noqa: F401; register with Base for create_all
from app.models.app_store_daily import AppStoreDaily  # noqa: F401; register with Base for create_all
from app.models.app_setting import AppSetting  # noqa: F401; register with Base for create_all
from app.models.user_event import UserEvent  # noqa: F401; register with Base for create_all
from app.models.book import BookList, BookListItem, BookListShare, TonightPick  # noqa: F401; register with Base for create_all
from app.models.practice import PracticeEntry  # noqa: F401; register with Base for create_all
from app.models.studio import StudioRole  # noqa: F401; register with Base for create_all
from app.models.push import PushSend, PushToken, WidgetKey  # noqa: F401; register with Base for create_all
from app.models.lifecycle_email import LifecycleEmailSend  # noqa: F401; register with Base for create_all
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from app.core.brand import BRAND_NAME

logger = logging.getLogger("uvicorn.error")


def _make_error_response(status_code: int, detail: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": detail},
    )


def _ensure_rls_tables() -> None:
    """Tables that must never exist without RLS: create them, RLS on, in one transaction,
    before create_all could make them bare. Idempotent. Two workers starting at once can
    race on CREATE; the loser logs and the winner's table stands."""
    from app.models.monologue_reference import DDL as REFERENCES_DDL
    from app.models.studio import DDL as STUDIO_DDL

    if engine.dialect.name != "postgresql":
        return
    for name, ddl in (("studio_roles", STUDIO_DDL), ("monologue_references", REFERENCES_DDL)):
        try:
            with engine.begin() as conn:
                for stmt in ddl:
                    conn.execute(stmt)
        except Exception as e:  # noqa: BLE001
            import logging

            logging.getLogger("uvicorn.error").warning("%s setup skipped: %s", name, e)


def _init_db() -> None:
    """Connect to DB, enable pgvector, create tables. Safe to call multiple times."""
    try:
        with engine.connect() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            conn.commit()
        _ensure_rls_tables()
        Base.metadata.create_all(bind=engine)
    except Exception as e:
        import logging
        logging.getLogger("uvicorn.error").warning(
            "Database unreachable at startup: %s. "
            "Check DATABASE_URL and network (e.g. internet/VPN). API will fail on DB requests.",
            e,
        )


def _warmup_search_cache_background():
    """Warm up search cache in background thread (non-blocking)."""

    def warmup():
        try:
            from app.services.search.cache_manager import cache_manager, COMMON_WARMUP_QUERIES
            from app.services.ai.langchain.embeddings import generate_embedding

            if not cache_manager.redis_enabled:
                logger.debug("Redis not available, skipping search cache warmup")
                return

            logger.info("Starting search cache warmup (%d queries)...", len(COMMON_WARMUP_QUERIES))
            cache_manager.warmup_common_queries(
                COMMON_WARMUP_QUERIES,
                lambda q: generate_embedding(q, model="text-embedding-3-large", dimensions=1536)
            )
            logger.info("Search cache warmup complete")
        except Exception as e:
            logger.warning("Search cache warmup failed (non-fatal): %s", e)

    thread = threading.Thread(target=warmup, daemon=True)
    thread.start()


def _warmup_title_catalogue_background():
    """Preload the play-title catalogue used for named-title detection.

    Loading it costs ~250 ms. Left to fault in lazily, that lands on whichever
    actor happens to search first after a deploy or a cache expiry, so it is
    paid here instead, off the request path.
    """

    def warmup():
        try:
            from app.core.database import SessionLocal
            from app.services.search.title_lookup import _load_catalogue

            db = SessionLocal()
            try:
                count = len(_load_catalogue(db))
                logger.info("Title catalogue warmed (%d titles)", count)
            finally:
                db.close()
        except Exception as e:
            logger.warning("Title catalogue warmup failed (non-fatal): %s", e)

    threading.Thread(target=warmup, daemon=True).start()


def _start_saved_piece_reminder_scheduler():
    """Hourly day-1 "you saved a piece" re-engagement (H-14: savers return 2.1x).

    An in-process daemon thread, on purpose: it reuses the API's own env and
    secrets (DATABASE_URL, RESEND_API_KEY), so there is no separate Render service
    to stand up and no dashboard step. Each saver is emailed at most once, claimed
    atomically in the DB (see services/email/saved_piece_reminder.py), so a
    redeploy or restart can never re-send. Production only; kill switch is
    SAVED_PIECE_REMINDER_ENABLED=false.
    """
    import os

    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "saved_piece_reminder",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("SAVED_PIECE_REMINDER_ENABLED"),
    )
    if not status.will_run:
        logger.warning(status.reason)
        return

    def loop():
        time.sleep(120)  # let the app settle after boot before the first run
        while True:
            try:
                from datetime import datetime, timezone

                from app.core.database import SessionLocal
                from app.services import app_settings
                from app.services.email.saved_piece_reminder import run_reminders

                # Runtime kill switch from the admin console (app_settings),
                # checked every run so a toggle takes effect within the hour with
                # no redeploy. Defaults to on. The env flag above is the hard kill.
                _db = SessionLocal()
                try:
                    enabled = app_settings.get_bool(
                        _db, app_settings.SAVED_PIECE_REMINDER_ENABLED, default=True
                    )
                finally:
                    _db.close()
                if not enabled:
                    time.sleep(max(60, 3600 - (time.time() % 3600)))
                    continue

                hour = datetime.now(timezone.utc).hour
                stats = run_reminders(send=True, active_hour=hour)
                if stats["eligible"]:
                    logger.info(
                        "saved_piece_reminder: eligible %s sent %s failed %s (hour %s UTC)",
                        stats["eligible"], stats["sent"], stats["failed"], hour,
                    )
            except Exception as e:  # noqa: BLE001
                logger.warning("saved_piece_reminder scheduler run failed (non-fatal): %s", e)
            # Wake at the top of the next hour so each save fires in its own hour.
            time.sleep(max(60, 3600 - (time.time() % 3600)))

    threading.Thread(target=loop, daemon=True).start()
    logger.info("Saved-piece reminder scheduler started (hourly)")


def _start_lifecycle_email_scheduler() -> None:
    """Hourly day-3 and day-10 return emails for new real accounts.

    Same shape as the saved-piece reminder: daemon thread on the web dyno,
    claimed atomically per (user, touch) in lifecycle_email_sends, sent in the
    UTC hour the person signed up. Runtime switch is
    app_settings.LIFECYCLE_EMAILS_ENABLED and it defaults to OFF, so a deploy
    of this code sends nothing until it is turned on in /admin/emails. Env
    hard-kill: LIFECYCLE_EMAILS_ENABLED=false.
    """
    import os

    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "lifecycle",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("LIFECYCLE_EMAILS_ENABLED"),
    )
    if not status.will_run:
        # WARNING, not a bare return. This scheduler was enabled in
        # app_settings for two weeks and sent nothing, with 34 actors inside
        # the eligible window, and no line anywhere said why.
        logger.warning(status.reason)
        return

    def loop() -> None:
        time.sleep(150)  # after the reminder (120s) and the sweep (90s)
        while True:
            # The triggered emails first, in a try of their own. First, because
            # both jobs draw on one weekly cap of two and the person who walked
            # away from a checkout should get that email rather than day10.
            # Their own try, so a fault in either job cannot silence the other.
            try:
                from app.core.database import SessionLocal
                from app.services import app_settings
                from app.services.email import triggered

                _db = SessionLocal()
                try:
                    triggered_on = app_settings.get_bool(
                        _db, app_settings.TRIGGERED_EMAILS_ENABLED, default=False
                    )
                finally:
                    _db.close()
                if not triggered_on:
                    logger.info(
                        "triggered: skipped, app_settings %s is off",
                        app_settings.TRIGGERED_EMAILS_ENABLED,
                    )
                else:
                    for stats in triggered.run_all(send=True):
                        logger.info(
                            "triggered %s: eligible %s sent %s failed %s",
                            stats["touch"], stats["eligible"], stats["sent"], stats["failed"],
                        )
            except Exception as e:  # noqa: BLE001
                logger.error("triggered email scheduler run FAILED: %s", e, exc_info=True)

            try:
                from datetime import datetime, timezone

                from app.core.database import SessionLocal
                from app.services import app_settings
                from app.services.email.lifecycle import run_all

                _db = SessionLocal()
                try:
                    enabled = app_settings.get_bool(_db, app_settings.LIFECYCLE_EMAILS_ENABLED, default=False)
                finally:
                    _db.close()
                hour = datetime.now(timezone.utc).hour
                if not enabled:
                    logger.info(
                        "lifecycle: skipped, app_settings %s is off (hour %s UTC)",
                        app_settings.LIFECYCLE_EMAILS_ENABLED, hour,
                    )
                else:
                    # Logged every hour, including eligible=0. Before this, a
                    # working scheduler with nothing to do and a thread that had
                    # died produced the same output: none.
                    for stats in run_all(send=True, active_hour=hour):
                        logger.info(
                            "lifecycle %s: eligible %s sent %s failed %s (hour %s UTC)",
                            stats["touch"], stats["eligible"], stats["sent"], stats["failed"], hour,
                        )
            except Exception as e:  # noqa: BLE001
                # ERROR, not warning: this loop going quiet is how two weeks of
                # return emails went unsent without anyone noticing.
                logger.error("lifecycle email scheduler run FAILED: %s", e, exc_info=True)
            time.sleep(max(60, 3600 - (time.time() % 3600)))

    threading.Thread(target=loop, daemon=True).start()
    logger.info("Lifecycle email scheduler started (hourly)")


def _start_audition_reminder_scheduler() -> None:
    """Hourly audition reminders (services/auditions/reminders.py).

    Runtime switch app_settings.AUDITION_REMINDERS_ENABLED, default OFF. Env
    hard-kill: AUDITION_REMINDERS_ENABLED=false. Production only, like every
    scheduler here: a local uvicorn talks to the prod pooler.
    """
    import os

    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "audition_reminders",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("AUDITION_REMINDERS_ENABLED"),
    )
    if not status.will_run:
        logger.warning(status.reason)
        return

    def loop() -> None:
        time.sleep(180)  # after the lifecycle loop's first pass
        while True:
            try:
                from app.core.database import SessionLocal
                from app.services import app_settings
                from app.services.auditions import reminders

                db = SessionLocal()
                try:
                    if not app_settings.get_bool(db, app_settings.AUDITION_REMINDERS_ENABLED, default=False):
                        logger.info("audition reminders: skipped, app_settings switch is off")
                    else:
                        stats = reminders.run(db, send=True)
                        logger.info(
                            "audition reminders: eligible %s sent %s failed %s",
                            stats["eligible"], stats["sent"], stats["failed"],
                        )
                finally:
                    db.close()
            except Exception as e:  # noqa: BLE001
                logger.error("audition reminder scheduler run FAILED: %s", e, exc_info=True)
            time.sleep(max(60, 3600 - (time.time() % 3600)))

    threading.Thread(target=loop, daemon=True, name="audition-reminders").start()
    logger.info("Audition reminder scheduler started (hourly)")


def _start_rehearsal_sweep_scheduler() -> None:
    """Hourly global sweep of rehearsal sessions left open.

    Until now the sweep only ran when a user started a *new* session, scoped to
    that user — so anyone who rehearsed once and never came back stayed
    `in_progress` forever, and the admin dashboard reported dead sessions from
    days ago as people currently rehearsing. A Render Cron Job would be a second
    paid service; this rides the existing web dyno, which is on `starter` and
    doesn't sleep.
    """
    # Production only. A dev server on the laptop points at the production
    # database (backend/.env), and a sweep from there is a write to prod from
    # a machine nobody is watching. Same gate as the other schedulers.
    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "rehearsal_sweep",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("REHEARSAL_SWEEP_ENABLED"),
    )
    if not status.will_run:
        logger.info(status.reason)
        return
    logger.info(status.reason)

    def loop() -> None:
        # Offset from the reminder scheduler so the two don't both wake on the
        # hour and contend for the single worker's DB connections.
        time.sleep(90)
        while True:
            try:
                from app.core.database import SessionLocal
                from app.services.rehearsal_cleanup import close_stale_sessions

                _db = SessionLocal()
                try:
                    closed = close_stale_sessions(_db)
                    if closed:
                        logger.info("rehearsal sweep: closed %s stale session(s)", closed)
                    # Cue keeps 90 days of text and no more (Supabase is near its cap).
                    from app.services.cue import trim_old

                    trimmed = trim_old(_db)
                    if trimmed:
                        logger.info("cue: trimmed %s old conversation(s)", trimmed)
                finally:
                    _db.close()
            except Exception as e:  # noqa: BLE001
                logger.warning("rehearsal sweep failed (non-fatal): %s", e)
            time.sleep(max(60, 3600 - (time.time() % 3600)))

    threading.Thread(target=loop, daemon=True).start()
    logger.info("Rehearsal session sweep started (hourly)")


def _warm_cue_client() -> None:
    try:
        from app.services.cue.agent import _client

        _client()
    except Exception as e:  # noqa: BLE001
        logger.warning("cue client warmup failed (non-fatal): %s", e)


def _start_comp_expiry_scheduler() -> None:
    """Daily digest of comped memberships about to lapse.

    A Stripe trial gets three days' warning from Stripe itself. A comp gets
    nothing — there is no subscription behind it to fire a webhook — so it ends
    in silence and the teacher finds out when their class cannot log in.

    Daily rather than hourly, and silent when nothing is expiring: a digest that
    arrives every day saying "nothing" is a digest you stop opening. Rides the
    existing web dyno like the other schedulers rather than adding a paid Render
    Cron Job.
    """

    # Production only, like the other schedulers. A dev server on Canberk's
    # laptop (uvicorn on :8000, backend/.env is the production pooler) ran this
    # loop too, with code from before the database claim, and the digest
    # arrived twice at 16:00 whenever the Mac was awake (Oct 3 and Oct 5, 2026).
    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "founder_digest",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("FOUNDER_DIGEST_ENABLED"),
    )
    if not status.will_run:
        logger.info(status.reason)
        return
    logger.info(status.reason)

    send_hour = int(os.getenv("COMP_EXPIRY_DIGEST_HOUR", "16"))  # 16:00 UTC ≈ 9am PT

    def loop() -> None:
        # Offset again from the other three so four threads don't wake together.
        time.sleep(150)
        while True:
            try:
                now = datetime.now(timezone.utc)
                today = now.strftime("%Y-%m-%d")
                # The date guard used to be a dict in this thread, which is
                # once per PROCESS. On 2026-10-02 two processes woke at 16:00
                # seven seconds apart and Canberk got "1 new teacher" twice.
                # app_settings.claim_day is one UPDATE, so only one of them
                # can win a given day, restarts and overlapping deploys included.
                if now.hour == send_hour:
                    from app.core.database import SessionLocal
                    from app.services import app_settings
                    from app.services.comp_expiry import send_comp_expiry_digest
                    from app.services.educator_signups import send_educator_signup_digest

                    _db = SessionLocal()
                    try:
                        # Not `continue`: that would skip the sleep below and spin.
                        mine = app_settings.claim_day(_db, app_settings.FOUNDER_DIGEST_SENT_ON, today)
                        if mine:
                            # Same daily slot: yesterday's App Store Connect numbers
                            # for the Ghost Light app. Apple publishes them in the
                            # morning Pacific; 16:00 UTC is after that. Swallows its
                            # own errors and reports missing env as a state.
                            from app.services.app_store_connect import sync_recent

                            synced = sync_recent(_db)
                            logger.info("app store sync: %s", synced)
                        count = send_comp_expiry_digest(_db) if mine else 0
                        # Same slot, separate email: teachers who made an account
                        # in the last day and have not been offered the comp yet.
                        # Both functions swallow their own errors, so one failing
                        # never blocks the other.
                        teachers = send_educator_signup_digest(_db) if mine else 0
                        if count:
                            logger.info("comp expiry digest: reported %s comp(s)", count)
                        if teachers:
                            logger.info("educator signup digest: reported %s teacher(s)", teachers)
                    finally:
                        _db.close()
            except Exception as e:  # noqa: BLE001
                logger.warning("comp expiry digest failed (non-fatal): %s", e)
            time.sleep(max(60, 3600 - (time.time() % 3600)))

    threading.Thread(target=loop, daemon=True).start()
    logger.info("Comp expiry digest scheduler started (daily at %02d:00 UTC)", send_hour)


def _start_ghostlight_push_scheduler():
    """Tonight's speech as a push, at seven on each actor's own clock
    (services/push.py). Every fifteen minutes; a night is knocked once. Gated
    like the others: ENVIRONMENT=production, GHOSTLIGHT_PUSH_ENABLED in the
    environment, and the app_settings switch (default on: there is nothing to
    send until a phone running the build with push hands over a token)."""
    import os

    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "ghostlight_push",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("GHOSTLIGHT_PUSH_ENABLED"),
    )
    if not status.will_run:
        logger.warning(status.reason)
        return

    def loop() -> None:
        time.sleep(240)
        while True:
            try:
                from app.core.database import SessionLocal
                from app.services import app_settings
                from app.services.push import run_next_day, run_tonight

                db = SessionLocal()
                try:
                    if not app_settings.get_bool(db, app_settings.GHOSTLIGHT_PUSH_ENABLED, default=True):
                        logger.info("ghostlight push: skipped, app_settings switch is off")
                    elif app_settings.get_bool(db, app_settings.GHOST_KNOCKS_ENABLED, default=False):
                        from app.services.ghost_knock import run_ghost

                        g = run_ghost(db, send=True)
                        if g["due"]:
                            logger.info("ghost knocks: due %s sent %s failed %s", g["due"], g["sent"], g["failed"])
                    else:
                        # Day two first: whoever it knocks is not knocked again by tonight's speech today.
                        try:
                            nd = run_next_day(db, send=True)
                            if nd["due"]:
                                logger.info("ghostlight next-day push: due %s sent %s failed %s",
                                            nd["due"], nd["sent"], nd["failed"])
                        except Exception as e:  # noqa: BLE001
                            db.rollback()
                            logger.error("ghostlight next-day push FAILED: %s", e, exc_info=True)
                        stats = run_tonight(db, send=True)
                        if stats["due"]:
                            logger.info("ghostlight push: due %s skipped %s sent %s failed %s",
                                        stats["due"], stats["skipped"], stats["sent"], stats["failed"])
                finally:
                    db.close()
            except Exception as e:  # noqa: BLE001
                logger.error("ghostlight push run FAILED: %s", e, exc_info=True)
            time.sleep(max(60, 900 - (time.time() % 900)))

    threading.Thread(target=loop, daemon=True, name="ghostlight-push").start()
    logger.info("Ghost Light push scheduler started (every 15 minutes)")


def _start_email_batch_resume() -> None:
    """Finish a bulk email a restart cut off, once, shortly after startup.

    A batch sends from a thread in this process, so every push to backend/
    (a Render redeploy) killed whatever was sending. The Ghost Light launch
    stopped at 179 of 1,195 on 2026-11-16 and nothing said so. Waits 90 s, so
    the server this one replaced has gone or shows as live and is left alone;
    only today's batches and only rows still queued (admin/emails.py
    batches_to_resume). Production only, like the schedulers above: a laptop
    on the production database must never send."""
    from app.services.scheduler_gate import scheduler_status

    status = scheduler_status(
        "email_batch_resume",
        environment=os.getenv("ENVIRONMENT"),
        flag=os.getenv("EMAIL_BATCH_RESUME_ENABLED"),
    )
    logger.info(status.reason)
    if not status.will_run:
        return

    def run() -> None:
        time.sleep(90)
        try:
            from app.api.admin.emails import resume_interrupted_batches

            resumed = resume_interrupted_batches()
            if resumed:
                logger.warning("email batch resume: finished batch(es) %s", resumed)
        except Exception as e:  # noqa: BLE001
            logger.error("email batch resume FAILED: %s", e, exc_info=True)

    threading.Thread(target=run, daemon=True, name="email-batch-resume").start()


@asynccontextmanager
async def lifespan(app: FastAPI):
    _init_db()
    try:
        ensure_pricing_tiers()
    except Exception as e:
        logger.warning("Could not ensure pricing tiers (non-fatal): %s", e)
    # Warmup search cache in background (non-blocking)
    _warmup_search_cache_background()
    _warmup_title_catalogue_background()
    _start_saved_piece_reminder_scheduler()
    _start_lifecycle_email_scheduler()
    _start_audition_reminder_scheduler()
    _start_rehearsal_sweep_scheduler()
    _start_comp_expiry_scheduler()
    _start_ghostlight_push_scheduler()
    _start_email_batch_resume()
    # Cue's Anthropic client takes ~7s to import and build on this box. Build it
    # off the startup path so the first actor after a deploy doesn't wait.
    threading.Thread(target=_warm_cue_client, daemon=True).start()
    yield


app = FastAPI(title=f"{BRAND_NAME} API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(Exception)
def uncaught_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return consistent 500 JSON for uncaught exceptions. HTTPException uses FastAPI's handler."""
    logger.exception("Unhandled exception: %s", exc)
    return _make_error_response(
        500,
        "An internal error occurred. Please try again later.",
    )


class LogCORSOriginMiddleware(BaseHTTPMiddleware):
    """Log Origin on OPTIONS so we can see what the browser sends (for CORS debugging)."""

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            origin = request.headers.get("origin", "(none)")
            logger.info("CORS preflight Origin: %s", origin)
        return await call_next(request)


# The library language of each request (CAN-19): the Turkish UI's
# X-ActorRise-Locale header serves it Turkish only, everything else English.
# Innermost, so it is set in the context the endpoint runs in.
from app.services.library_language import LibraryLanguageMiddleware  # noqa: E402

app.add_middleware(LibraryLanguageMiddleware)

# Log OPTIONS origin first (runs last), then CORS
app.add_middleware(LogCORSOriginMiddleware)

# Configure CORS (OPTIONS preflight must succeed or browser blocks requests)
# allow_origins from env; the regex covers *.vercel.app, actorrise.com and
# ghostlight.actor (the domain the site moves to, 2026-11-16; both stay allowed).
CORS_ORIGIN_REGEX = r"^https://([^/]+\.vercel\.app|(www\.)?actorrise\.com|(www\.)?ghostlight\.actor)$"
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(account_router)
app.include_router(auth_router)
app.include_router(contact_router)
app.include_router(feedback_router)
app.include_router(cue_router)
app.include_router(profile_router)
app.include_router(resume_router)
app.include_router(monologues_router)
app.include_router(film_tv_router)
app.include_router(scenes_router)
app.include_router(rehearsal_router)
app.include_router(speech_router)
app.include_router(scripts_router)
app.include_router(audition_router)
app.include_router(auditions_router)
app.include_router(class_links_router)
app.include_router(class_shelf_router)
app.include_router(monologue_work_router)
app.include_router(studio_router)
app.include_router(community_router)
app.include_router(tapes_router)
app.include_router(public_router)
app.include_router(pricing_router)
app.include_router(subscriptions_router)
app.include_router(tracking_router)
app.include_router(events_router)
app.include_router(webhooks_router)
app.include_router(admin_monologues_router)
app.include_router(admin_film_tv_router)
app.include_router(admin_stats_router)
app.include_router(admin_users_router)
app.include_router(admin_organizations_router)
app.include_router(partners_router)
app.include_router(shelf_router)
app.include_router(book_router)
app.include_router(practice_router)
app.include_router(push_router)
app.include_router(admin_pulse_router)
app.include_router(admin_auditions_router)
app.include_router(admin_feedback_router)
app.include_router(admin_cue_router)
app.include_router(admin_emails_router)
app.include_router(admin_ghostlight_router)
app.include_router(admin_searches_router)
app.include_router(admin_stripe_revenue_router)
app.include_router(admin_sessions_router)
app.include_router(founding_actors_router)
app.include_router(admin_founding_actors_router)
app.include_router(loop_bridge_router)


@app.get("/")
def root():
    return {"message": f"{BRAND_NAME} API is running"}


@app.get("/health")
def health_check():
    return {"status": "healthy"}
