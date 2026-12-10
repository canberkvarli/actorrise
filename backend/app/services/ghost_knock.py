"""The ghost light knocks: one character, four knocks, then quiet.

The ghost light is the lamp left burning on an empty stage. When an actor with
a phone that said yes stays away, it says one line at the hour they picked, on
days 1, 2, 4 and 7 after they were last in, and then nothing until they come
back (Canberk, 2026-12-10: "duolingo style almost"). Day two is the leak: 441
of 514 free people came on one day only.

Funny, never guilty, and never about what they read, saved or searched
(Canberk, 2026-11-20). The tap opens their piece, which only the phone sees.

A line is told to an actor once. When day 1 has no new line left, they are a
regular, and day 1 is tonight's speech (services/push.py). The later days start
over instead: by then it has been a long while. So does day 1 in Turkish, where
tonight's speech would be an English one.

Off until app_settings.GHOST_KNOCKS_ENABLED is on. On, main.py runs this
instead of run_next_day and run_tonight, so there is one knock a day.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.actor import MonologueFavorite
from app.models.audition import Audition
from app.models.book import TonightPick
from app.models.practice import PracticeEntry
from app.models.push import PushSend, PushToken
from app.models.search_log import MonologueView
from app.models.user import User
from app.models.user_event import UserEvent
from app.services import push

Line = Tuple[str, str]

#: Days since they were last in, on their calendar, that get a knock.
STEPS = (1, 2, 4, 7)
#: "A new piece every week" asked for less, so it gets less.
WEEKLY_STEPS = (2, 7)

#: (step, goal or None) -> {key: line}. The key is stored in push_sends.kind, so
#: never reuse one for different words: it is how a line is told only once.
LINES: Dict[str, Dict[Tuple[int, Optional[str]], Dict[str, Line]]] = {
    "en": {
        (1, "audition"): {
            "x": ("Casting isn't here yet", "It's just me. Good time to get it wrong."),
            "y": ("Run it once today", "You, in the waiting room, will be grateful."),
        },
        (1, None): {
            "a": ("I left the light on", "Ten minutes?"),
            "b": ("The stage is yours", "Nobody else wants it. I asked around."),
            "c": ("It's quiet in here", "Too quiet. Bring a monologue."),
        },
        (2, "weekly"): {"w": ("Time for a new one?", "There's a stack of speeches here and only one of me.")},
        (2, None): {
            "a": ("The stage is empty", "I checked twice."),
            "b": ("Still just me in here", "The seats are terrible company."),
        },
        (4, None): {
            "a": ("I've started doing the monologues myself", "It's not going well."),
            "b": ("I tried a scene with the curtain", "It kept closing on me."),
        },
        (7, None): {
            "a": ("I'll stop knocking", "The light stays on."),
            "b": ("Last knock from me", "You know where the light is."),
        },
    },
    # The Turkish app is mainly scenes, so these say sahne, not tirat.
    "tr": {
        (1, "audition"): {
            "x": ("Daha kimse gelmedi", "Bir tek ben varım. Yanılmanın tam zamanı."),
            "y": ("Bugün bir kere oyna", "Seçme kapısında beklerken bana teşekkür edersin."),
        },
        (1, None): {
            "a": ("Işığı açık bıraktım", "On dakikan var mı?"),
            "b": ("Sahne senin", "Başka isteyen yok. Sordum."),
            "c": ("Burası çok sessiz", "Fazla sessiz. Bir sahne getir."),
        },
        (2, "weekly"): {"w": ("Yeni bir sahne zamanı mı?", "Burada bir yığın sahne var, ben tek başımayım.")},
        (2, None): {
            "a": ("Sahne boş", "İki kere baktım."),
            "b": ("Hâlâ bir tek ben varım", "Koltuklarla da sohbet olmuyor."),
        },
        (4, None): {
            "a": ("Sahneleri tek başıma oynamaya başladım", "Pek iyi gitmiyor."),
            "b": ("Perdeyle sahne çalıştım", "Yüzüme kapanıp durdu."),
        },
        (7, None): {
            "a": ("Artık kapını çalmayacağım", "Işık açık kalıyor."),
            "b": ("Bu son çalışım", "Işığın yerini biliyorsun."),
        },
    },
}


def last_seen(db: Session, user_id: int, tokens: List[PushToken]) -> Optional[datetime]:
    """The last sign of the actor anywhere: a read, a save, a practice entry, an
    answered pick, something they did on the site or in the app, or the app
    opening (it re-registers its token on launch)."""
    seen = [
        db.query(func.max(m.created_at)).filter(m.user_id == user_id).scalar()
        for m in (MonologueView, MonologueFavorite, PracticeEntry)
    ]
    seen.append(db.query(func.max(TonightPick.created_at)).filter(
        TonightPick.user_id == user_id, TonightPick.answer.isnot(None)).scalar())
    seen.append(db.query(func.max(UserEvent.created_at)).filter(
        UserEvent.user_id == user_id, UserEvent.event_name.notin_(push.SERVER_EVENTS)).scalar())
    seen.extend(t.updated_at or t.created_at for t in tokens)
    found = [push._utc(s) for s in seen if s is not None]
    return max(found) if found else None  # type: ignore[type-var]


def line_for(db: Session, user_id: int, step: int, goal: Optional[str], lang: str) -> Optional[Tuple[str, Line]]:
    """(kind, line) this actor has not been told yet; None when day 1 has run out."""
    book = LINES[lang]
    pool = {**book.get((step, goal), {}), **book[(step, None)]}
    kinds = [f"ghost_{step}_{key}" for key in pool]
    told = dict(
        db.query(PushSend.kind, func.max(PushSend.day))
        .filter(PushSend.user_id == user_id, PushSend.kind.in_(kinds)).group_by(PushSend.kind).all()
    )
    fresh = [k for k in kinds if k not in told]
    if fresh:
        kind = fresh[0]
    elif step == 1 and lang == "en":
        return None
    else:
        kind = min(kinds, key=lambda k: told[k])  # the one told longest ago
    return kind, pool[kind.rsplit("_", 1)[1]]


def _audition_near(db: Session, user_id: int, day: date, zone) -> bool:
    """An audition today or tomorrow: the phone's own reminders have the day."""
    start = datetime.combine(day, time.min, tzinfo=zone).astimezone(timezone.utc)
    end = datetime.combine(day + timedelta(days=2), time.min, tzinfo=zone).astimezone(timezone.utc)
    when = func.coalesce(Audition.starts_at, Audition.due_at)
    return db.query(Audition.id).filter(
        Audition.user_id == user_id, Audition.deleted_at.is_(None), when >= start, when < end
    ).first() is not None


def run_ghost(db: Session, now: Optional[datetime] = None, send: bool = True) -> dict:
    """One pass: everyone whose hour it is and whose day has a knock. At most one a day."""
    now = push._utc(now) or datetime.now(timezone.utc)
    stats = {"due": 0, "sent": 0, "failed": 0}
    by_user: Dict[int, List[PushToken]] = {}
    for t in db.query(PushToken).filter(PushToken.disabled_at.is_(None)).all():
        by_user.setdefault(int(t.user_id), []).append(t)
    for user_id, tokens in by_user.items():
        # One phone: old installs leave tokens behind that still reach it.
        phone = push._newest(tokens, now)
        zone = push._zone(phone.tz)
        local = now.astimezone(zone)
        if local.hour != (phone.knock_hour if phone.knock_hour is not None else push.TONIGHT_HOUR):
            continue
        seen = last_seen(db, user_id, tokens)
        if seen is None:
            continue
        day = local.date()
        away = (day - seen.astimezone(zone).date()).days
        if away not in (WEEKLY_STEPS if phone.goal == "weekly" else STEPS):
            continue
        if db.query(PushSend.id).filter(PushSend.user_id == user_id, PushSend.day == day).first():
            continue
        if _audition_near(db, user_id, day, zone):
            continue
        stats["due"] += 1
        lang = "tr" if db.query(User.ui_language).filter(User.id == user_id).scalar() == "tr" else "en"
        told = line_for(db, user_id, away, phone.goal, lang)
        if told is None:
            push.send_tonight(db, user_id, tokens, day, now, stats, send)
            continue
        kind, (title, body) = told
        # Written before sending: a crash after the send must not mean a second knock.
        db.add(PushSend(user_id=user_id, kind=kind, day=day))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        if not send:
            continue
        data: dict = {"moment": "ghost", "line": kind}
        # The Turkish app has no monologue rooms: the tap just opens it.
        piece = push._piece_for(db, user_id) if lang == "en" else None
        if piece is not None:
            data.update({"monologueId": str(piece), "url": f"ghostlight://read/{piece}"})
        tickets = push.send_expo([{"to": phone.token, "title": title, "body": body, "sound": "default", "data": data}])
        ticket = tickets[0] if tickets else {}
        if ticket.get("status") == "ok":
            stats["sent"] += 1
        else:
            stats["failed"] += 1
            if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                phone.disabled_at = datetime.now(timezone.utc)  # type: ignore[assignment]
        db.commit()
    return stats
