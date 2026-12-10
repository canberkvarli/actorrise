"""Read/write helpers for the global app_settings key/value table.

Keep keys here as constants so callers don't pass raw strings around.
"""

from sqlalchemy.orm import Session

from app.models.app_setting import AppSetting


# Cosine-similarity floor below which a search returns no results (see
# semantic_search.WEAK_MATCH_FLOOR). Tunable from the admin console so the
# noise/coverage tradeoff can be adjusted without a deploy.
SEARCH_RELEVANCE_FLOOR = "search_relevance_floor"

# When true, the hourly day-1 "you saved a piece" re-engagement scheduler sends.
# Flip off from the admin console to pause it at runtime (takes effect within the
# hour) without a Render env change or redeploy. The env var
# SAVED_PIECE_REMINDER_ENABLED=false remains a hard kill that stops the scheduler
# from starting at all.
SAVED_PIECE_REMINDER_ENABLED = "saved_piece_reminder_enabled"

# Day-3 / day-10 lifecycle emails (services/email/lifecycle.py). Defaults to
# OFF: the scheduler ships with the code, but nothing sends until the founder
# flips it on from the admin console. Same env hard-kill pattern:
# LIFECYCLE_EMAILS_ENABLED=false stops the scheduler from starting at all.
LIFECYCLE_EMAILS_ENABLED = "lifecycle_emails_enabled"

# The triggered emails (services/email/triggered.py): checkout walked away
# from, stopped by a wall. Defaults to OFF and has
# its own switch, so the copy can be read and approved without touching day3
# and day10. They ride the lifecycle scheduler, so LIFECYCLE_EMAILS_ENABLED=false
# in the environment stops these too.
TRIGGERED_EMAILS_ENABLED = "triggered_emails_enabled"
# The audition tracker's prep / night-before / morning-after emails
# (services/auditions/reminders.py). Defaults OFF; turned on at launch.
AUDITION_REMINDERS_ENABLED = "audition_reminders_enabled"
# Ghost Light's nightly push (services/push.py). Defaults ON: nothing goes out
# until a phone on the build with push has handed over a token.
GHOSTLIGHT_PUSH_ENABLED = "ghostlight_push_enabled"
# The ghost light's own knocks (services/ghost_knock.py). OFF until Canberk has
# approved the lines. On, they replace the day-two push and take over when
# tonight's speech goes out. scripts/ghost_knocks.py turns it on and off.
GHOST_KNOCKS_ENABLED = "ghost_knocks_enabled"
# The Plus trial without a card (2026-11-16). OFF by default. On: checkout
# stops asking for a card on the trial (Stripe payment_method_collection
# "if_required"), the walls stop saying "card on file", and a trialist with no
# card sees an in-app reminder to add one. The trial already ends with
# missing_payment_method "cancel", so a trial nobody adds a card to just stops:
# no charge, no unpaid invoice. Five of six who reached Stripe in the week to
# 11-16 left at the card form, with Apple Pay, Google Pay and Link all on.
NO_CARD_TRIAL_ENABLED = "no_card_trial_enabled"


def get_bool(db: Session, key: str, default: bool = False) -> bool:
    """Return a stored boolean setting, or `default` if the row doesn't exist."""
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if row is None or row.value is None:
        return default
    return row.value.strip().lower() in ("true", "1", "yes", "on")


def set_bool(db: Session, key: str, value: bool) -> bool:
    """Upsert a boolean setting and return the stored value. Commits."""
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    serialized = "true" if value else "false"
    if row is None:
        row = AppSetting(key=key, value=serialized)
        db.add(row)
    else:
        row.value = serialized
    db.commit()
    return value


def get_float(db: Session, key: str, default: float = 0.0) -> float:
    """Return a stored float setting, or `default` if missing or unparseable.

    Never raises: a typo in the admin console must not take search down.
    """
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if row is None or row.value is None:
        return default
    try:
        return float(row.value.strip())
    except (TypeError, ValueError):
        return default


def set_float(db: Session, key: str, value: float) -> float:
    """Upsert a float setting and return the stored value. Commits."""
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if row is None:
        db.add(AppSetting(key=key, value=str(value)))
    else:
        row.value = str(value)
    db.commit()
    return value


def set_value(db: Session, key: str, value: str) -> str:
    """Upsert a raw string setting and return it. Commits.

    The typed setters (set_bool/set_float) are the normal path; this exists for
    callers that already hold a serialized string (and for tests that need to
    plant an unparseable value to exercise the get_* fallbacks).
    """
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if row is None:
        db.add(AppSetting(key=key, value=value))
    else:
        row.value = value
    db.commit()
    return value


# The founder's daily digests (comp expiry + new teachers) are sent once a
# day. "Once" used to be a dict in the scheduler thread's memory, which is
# once per PROCESS: on 2026-10-02 two processes woke at 16:00 UTC seven
# seconds apart and the "1 new teacher" mail arrived twice.
FOUNDER_DIGEST_SENT_ON = "founder_digest_sent_on"


def claim_day(db: Session, key: str, day: str) -> bool:
    """Compare-and-set a date-stamped setting. True once per day across processes.

    The first caller to move `key` from anything-but-`day` to `day` wins;
    everyone else on the same day gets False. Done as one UPDATE (or one
    INSERT guarded by the unique key) rather than read-then-write, so two
    processes racing at the same second cannot both win.
    """
    from sqlalchemy import text
    from sqlalchemy.exc import IntegrityError

    moved = db.execute(
        text("UPDATE app_settings SET value = :day WHERE key = :key AND value IS DISTINCT FROM :day"),
        {"key": key, "day": day},
    ).rowcount
    if moved:
        db.commit()
        return True
    exists = db.query(AppSetting.key).filter(AppSetting.key == key).first()
    if exists is not None:
        db.rollback()
        return False
    try:
        db.add(AppSetting(key=key, value=day))
        db.commit()
        return True
    except IntegrityError:
        db.rollback()
        return False
