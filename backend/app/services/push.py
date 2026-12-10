"""Ghost Light's push: tonight's speech at seven on the actor's own clock.

Until now every knock was scheduled on the phone, so an actor who had not
opened the app in a while was never reached. This sends one push a night,
"Tonight's speech", at seven local time, to an actor with a phone that said
yes, and only when they have not already been in the work tonight: a speech
read, a check-in, tonight's speech answered. Missing a night is never named.

Audition reminders stay on the phone (and in email); they are scheduled the
moment an audition is saved, so a push for them would only knock twice.

Sent through Expo's push service; a phone Expo says is gone is switched off.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Iterable, List, Optional
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.actor import Monologue, MonologueFavorite, Play
from app.models.book import TonightPick
from app.models.practice import PracticeEntry
from app.models.push import PushSend, PushToken
from app.models.search_log import MonologueView
from app.models.user import User
from app.models.user_event import UserEvent

logger = logging.getLogger(__name__)

EXPO_URL = "https://exp.host/--/api/v2/push/send"
#: The hour the knock comes, on the actor's clock.
TONIGHT_HOUR = 19
KIND_TONIGHT = "tonight"
#: The day-two knock (run_next_day below). Once per actor, ever.
KIND_NEXT_DAY = "next_day"


def _zone(tz: Optional[str]):
    try:
        return ZoneInfo(tz) if tz else timezone.utc
    except Exception:
        return timezone.utc


def send_expo(messages: List[dict]) -> List[dict]:
    """Send in hundreds, Expo's limit. Returns the tickets, one per message."""
    tickets: List[dict] = []
    for i in range(0, len(messages), 100):
        chunk = messages[i:i + 100]
        try:
            r = httpx.post(EXPO_URL, json=chunk, timeout=20, headers={"Accept": "application/json"})
            data = r.json().get("data", [])
        except Exception as e:  # noqa: BLE001
            logger.error("push: expo send failed: %s", e)
            data = [{"status": "error", "message": str(e)} for _ in chunk]
        tickets.extend(data if isinstance(data, list) else [data])
    return tickets


def _been_in_tonight(db: Session, user_id: int, start_utc: datetime, day) -> bool:
    """Already in the work tonight: no knock needed."""
    if db.query(PracticeEntry.id).filter(PracticeEntry.user_id == user_id, PracticeEntry.day == day).first():
        return True
    if db.query(TonightPick.id).filter(TonightPick.user_id == user_id, TonightPick.day == day, TonightPick.answer.isnot(None)).first():
        return True
    return db.query(MonologueView.id).filter(
        MonologueView.user_id == user_id, MonologueView.created_at >= start_utc
    ).first() is not None


#: Unanswered tonight knocks in a row before the knock goes quiet. The phone's own rule (nudges.ts).
QUIET_AFTER = 5


def _quiet(db: Session, user_id: int, zone) -> bool:
    """The last five knocks went unanswered: nothing done in the app since the first of them.

    Comes back by itself: one read, one practice entry or one answered pick
    after that first knock and the next night knocks again.
    """
    days = [
        d for (d,) in db.query(PushSend.day)
        .filter(PushSend.user_id == user_id, PushSend.kind == KIND_TONIGHT)
        .order_by(PushSend.day.desc())
        .limit(QUIET_AFTER)
        .all()
    ]
    if len(days) < QUIET_AFTER:
        return False
    first = days[-1]
    since = datetime(first.year, first.month, first.day, tzinfo=zone).astimezone(timezone.utc).replace(tzinfo=None)
    if db.query(PracticeEntry.id).filter(PracticeEntry.user_id == user_id, PracticeEntry.day >= first).first():
        return False
    if db.query(TonightPick.id).filter(TonightPick.user_id == user_id, TonightPick.day >= first, TonightPick.answer.isnot(None)).first():
        return False
    return db.query(MonologueView.id).filter(MonologueView.user_id == user_id, MonologueView.created_at >= since).first() is None


def due_tonight(db: Session, now: Optional[datetime] = None) -> Iterable[tuple]:
    """(user_id, tokens, zone, local date) for every actor whose seven o'clock is now."""
    now = now or datetime.now(timezone.utc)
    rows = db.query(PushToken).filter(PushToken.disabled_at.is_(None)).all()
    by_user: dict = {}
    for t in rows:
        by_user.setdefault(int(t.user_id), []).append(t)
    for user_id, tokens in by_user.items():
        newest = max(tokens, key=lambda t: t.updated_at or t.created_at or now)
        zone = _zone(newest.tz)
        local = now.astimezone(zone)
        if local.hour != TONIGHT_HOUR:
            continue
        yield user_id, tokens, zone, local.date()


def send_tonight(db: Session, user_id: int, tokens: List[PushToken], day, now: datetime, stats: dict, send: bool = True) -> None:
    """Tonight's speech to one actor, written down before it is sent. Counts into `stats`."""
    from app.services.tonight import pick_for

    last = db.query(TonightPick.house).filter(TonightPick.user_id == user_id).order_by(TonightPick.day.desc()).first()
    house = last[0] if last else "stage"
    pick = pick_for(db, user_id, house, day)
    if pick is None:
        return
    found = (
        db.query(Monologue.id, Monologue.character_name, Play.title)
        .join(Play, Play.id == Monologue.play_id)
        .filter(Monologue.id == pick.monologue_id)
        .first()
    )
    if found is None:
        return
    mid, character, play = found
    # Written before sending: a crash after the send must not mean a second knock.
    db.add(PushSend(user_id=user_id, kind=KIND_TONIGHT, day=day))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return
    if not send:
        return
    # One knock per actor, to the phone that registered last. Every fresh
    # install (each TestFlight build, a reinstall) can leave its own token
    # behind, and old tokens can still reach the same phone: sending to all
    # of them was the same notification three times at once (2026-11-08).
    newest = max(tokens, key=lambda t: t.updated_at or t.created_at or now)
    tokens = [newest]
    messages = [{
        "to": t.token,
        "title": "Tonight's speech",
        "body": f"{str(character).title()}, from {play}.",
        "sound": "default",
        # The phone's own reminders carry the same data, so a tap is handled the same way.
        "data": {"moment": "tonight", "monologueId": str(mid), "url": f"ghostlight://read/{mid}"},
    } for t in tokens]
    tickets = send_expo(messages)
    for t, ticket in zip(tokens, tickets):
        if ticket.get("status") == "ok":
            stats["sent"] += 1
            continue
        stats["failed"] += 1
        if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
            t.disabled_at = datetime.now(timezone.utc)  # type: ignore[assignment]
    db.commit()


def run_tonight(db: Session, now: Optional[datetime] = None, send: bool = True) -> dict:
    """One pass: knock everyone whose seven o'clock it is, once a night."""
    now = now or datetime.now(timezone.utc)
    stats = {"due": 0, "skipped": 0, "quiet": 0, "sent": 0, "failed": 0}
    for user_id, tokens, zone, day in due_tonight(db, now):
        stats["due"] += 1
        if db.query(PushSend.id).filter(PushSend.user_id == user_id, PushSend.kind.in_((KIND_TONIGHT, KIND_NEXT_DAY)), PushSend.day == day).first():
            # Tonight already knocked, or the next-day knock went today: one knock a day.
            continue
        start = datetime(day.year, day.month, day.day, tzinfo=zone).astimezone(timezone.utc).replace(tzinfo=None)
        if _been_in_tonight(db, user_id, start, day):
            stats["skipped"] += 1
            continue
        if _quiet(db, user_id, zone):
            stats["quiet"] += 1
            continue
        send_tonight(db, user_id, tokens, day, now, stats, send)
    return stats


# --- Day two -----------------------------------------------------------------
#
# Day two is the leak: of 535 free actors in the 30 days to 2026-12-06, 463 came
# on one day only. So one knock, once per actor ever, about a day after the
# first read or save, to an app actor who has not been back since.
#
# The words never name what they read or saved (Canberk, 2026-11-20: a note that
# quotes it reads as being watched). The tap opens the piece, which only the
# phone sees.

#: Hours after the first read or save that the knock may come.
NEXT_DAY_FROM_H = 20
NEXT_DAY_UNTIL_H = 28
#: Anything within this long of the first read or save is still day one.
FIRST_DAY_H = 12
#: Local hours a day-two knock may land in (09:00 to 21:59). The tonight knock
#: only ever comes at seven, so this is the same courtesy, stretched.
NEXT_DAY_HOURS = range(9, 22)

NEXT_DAY_COPY = {
    "en": ("Your piece is still on the stand", "Right where you left it. Ten minutes?"),
    "tr": ("Parçan seni bekliyor", "Bıraktığın yerde duruyor. On dakika ayırır mısın?"),
}


def _utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Aware UTC; Postgres hands back aware, the SQLite fixture naive (stored as UTC)."""
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _first_activity(db: Session, user_id: int) -> Optional[datetime]:
    """The first read or save this actor ever made."""
    firsts = [
        db.query(func.min(MonologueView.created_at)).filter(MonologueView.user_id == user_id).scalar(),
        db.query(func.min(MonologueFavorite.created_at)).filter(MonologueFavorite.user_id == user_id).scalar(),
    ]
    found = [_utc(f) for f in firsts if f is not None]
    return min(found) if found else None  # type: ignore[type-var]


#: user_events rows the server writes by itself. An email going out is not the
#: actor coming back (a day-3 email did exactly that to one on 2026-12-09).
SERVER_EVENTS = (
    "email_sent", "audition_reminder_sent", "app_subscription_event", "trial_started", "trial_ended",
    "trial_converted", "reverse_trial_arm", "reverse_trial_started",
)


def _came_back(db: Session, user_id: int, after: datetime, tokens: List[PushToken]) -> bool:
    """Any sign of the actor after day one: a read, a save, a practice entry, an
    answered pick, an app event, or the app opening (it re-registers its push
    token on every launch, which moves updated_at)."""
    # Naive UTC in the filter, as run_tonight does: the database's clock is UTC.
    since = after.replace(tzinfo=None)
    for model in (MonologueView, MonologueFavorite, PracticeEntry):
        if db.query(model.id).filter(model.user_id == user_id, model.created_at > since).first():
            return True
    if db.query(UserEvent.id).filter(
        UserEvent.user_id == user_id, UserEvent.created_at > since, UserEvent.event_name.notin_(SERVER_EVENTS)
    ).first():
        return True
    if db.query(TonightPick.id).filter(
        TonightPick.user_id == user_id, TonightPick.answer.isnot(None), TonightPick.created_at > since
    ).first():
        return True
    return any((_utc(t.updated_at) or after) > after for t in tokens)


def _piece_for(db: Session, user_id: int) -> Optional[int]:
    """The piece a tap opens: the newest one still saved, else the last one read."""
    fav = (
        db.query(MonologueFavorite.monologue_id)
        .filter(MonologueFavorite.user_id == user_id, MonologueFavorite.removed_at.is_(None))
        .order_by(MonologueFavorite.created_at.desc())
        .first()
    )
    if fav:
        return int(fav[0])
    view = (
        db.query(MonologueView.monologue_id)
        .filter(MonologueView.user_id == user_id)
        .order_by(MonologueView.created_at.desc())
        .first()
    )
    return int(view[0]) if view else None


def _newest(tokens: List[PushToken], now: datetime) -> PushToken:
    return max(tokens, key=lambda t: _utc(t.updated_at) or _utc(t.created_at) or now)


def due_next_day(db: Session, now: Optional[datetime] = None) -> Iterable[tuple]:
    """(user_id, tokens, local date, piece id, language) for every app actor whose day-two knock is due now."""
    now = _utc(now) or datetime.now(timezone.utc)
    rows = db.query(PushToken).filter(PushToken.disabled_at.is_(None)).all()
    by_user: dict = {}
    for t in rows:
        by_user.setdefault(int(t.user_id), []).append(t)
    for user_id, tokens in by_user.items():
        # Once ever: an earlier day-two knock, on any day, and it is done.
        if db.query(PushSend.id).filter(PushSend.user_id == user_id, PushSend.kind == KIND_NEXT_DAY).first():
            continue
        first = _first_activity(db, user_id)
        if first is None:
            continue
        age_h = (now - first).total_seconds() / 3600
        if not (NEXT_DAY_FROM_H <= age_h < NEXT_DAY_UNTIL_H):
            continue
        local = now.astimezone(_zone(_newest(tokens, now).tz))
        if local.hour not in NEXT_DAY_HOURS:
            continue
        if _came_back(db, user_id, first + timedelta(hours=FIRST_DAY_H), tokens):
            continue
        # Tonight's speech already knocked today: one knock a day.
        if db.query(PushSend.id).filter(PushSend.user_id == user_id, PushSend.day == local.date()).first():
            continue
        lang = db.query(User.ui_language).filter(User.id == user_id).scalar()
        yield user_id, tokens, local.date(), _piece_for(db, user_id), ("tr" if lang == "tr" else "en")


def run_next_day(db: Session, now: Optional[datetime] = None, send: bool = True) -> dict:
    """One pass of the day-two knock. Written down before sending, so a restart cannot knock twice."""
    now = _utc(now) or datetime.now(timezone.utc)
    stats = {"due": 0, "sent": 0, "failed": 0}
    for user_id, tokens, day, piece, lang in list(due_next_day(db, now)):
        stats["due"] += 1
        db.add(PushSend(user_id=user_id, kind=KIND_NEXT_DAY, day=day))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        if not send:
            continue
        newest = _newest(tokens, now)
        title, body = NEXT_DAY_COPY[lang]
        data: dict = {"moment": "next_day"}
        if piece is not None:
            # The tap opens the piece; the words on the lock screen never name it.
            data.update({"monologueId": str(piece), "url": f"ghostlight://read/{piece}"})
        tickets = send_expo([{"to": newest.token, "title": title, "body": body, "sound": "default", "data": data}])
        ticket = tickets[0] if tickets else {}
        if ticket.get("status") == "ok":
            stats["sent"] += 1
        else:
            stats["failed"] += 1
            if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                newest.disabled_at = datetime.now(timezone.utc)  # type: ignore[assignment]
        db.commit()
    return stats
