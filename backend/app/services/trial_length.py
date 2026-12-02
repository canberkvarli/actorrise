"""How long a Plus trial runs for this actor on the web: none, since 2026-12-02.

No web trial since 2026-12-02 (Canberk, 2026-11-24: "we are a premium app, we
already give free stuff"); checkout charges the first day. The app keeps its 3
days through Apple's intro offer, which this module does not decide. The week
of 3-day web trials before it (11-24 to 12-01) saw 0 checkouts and 0 trials.
3 flat from 2026-11-24 (Canberk: "i need money and need ppl to hit it for
sure"). 3 and 7 from 2026-11-16, 7 and 14 before. Until 11-24 the longer
trial belonged to anyone who had finished a scene. It is the one
behaviour that shows the product working, and until now it won nothing: of the
22 actors who started the guided scene in its first three days, 6 finished.

"Finished" is the server's word, never the browser's. It means a v2 run that
journal.is_fully_read accepts: a `completed` event AND an actor_line_read for
every one of the actor's lines in that scene (the journal is client-written,
so `completed` alone is one forged POST and buys nothing) AND spoken: at least
half those lines heard (services/rehearsal/spoken). Since 2026-11-07 a guided
run skipped through on a dead mic reaches the end but earns nothing; before
that it earned the second week. Or, from before v2,
a rehearsal_sessions row the old deliver endpoint closed as `completed`. Those
old rows still count; nobody loses a week they earned. The browser also
reports guided_scene_finished through POST /api/events, and that event is
deliberately NOT read here: any signed-in client can post it, and a name a
client can send must not be able to grant something. Checked 2026-09-29: all
6 actors with that event, tap mode included, also hold a completed session, so
nothing is lost by ignoring it.

Decided here and only here. Checkout asks this module, /api/subscriptions/me
reports what it says, and every surface prints that number instead of carrying
its own.
"""

from __future__ import annotations

import logging

from app.models.actor import RehearsalSession

logger = logging.getLogger(__name__)

BASE_TRIAL_DAYS = 0
# Finishing a scene earns nothing longer since 2026-11-24. Kept, and equal, so
# the earned path can come back as one number. 0 means no trial: checkout
# skips trial_period_days, and the two trial emails are not sent.
EARNED_TRIAL_DAYS = BASE_TRIAL_DAYS


def has_finished_a_scene(db, user_id: int) -> bool:
    try:
        from app.services.rehearsal import journal

        if journal.user_has_finished_a_scene(db, user_id):
            return True
        return (
            db.query(RehearsalSession.id)
            .filter(
                RehearsalSession.user_id == user_id,
                RehearsalSession.status == "completed",
            )
            .first()
            is not None
        )
    except Exception as exc:  # noqa: BLE001
        # Never let a lookup stand between an actor and the checkout. Failing
        # gives the shorter trial, never the longer one.
        logger.warning("trial_length: lookup failed for user %s: %s", user_id, exc)
        try:
            db.rollback()
        except Exception:
            pass
        return False


def trial_days_for(db, user_id: int) -> int:
    if EARNED_TRIAL_DAYS == BASE_TRIAL_DAYS:
        return BASE_TRIAL_DAYS
    return EARNED_TRIAL_DAYS if has_finished_a_scene(db, user_id) else BASE_TRIAL_DAYS
