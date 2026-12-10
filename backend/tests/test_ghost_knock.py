"""The ghost light's knocks: days 1, 2, 4 and 7 away, at the actor's hour, one
a day, each line once, quiet after the last, and the words name nothing."""

import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock
from zoneinfo import ZoneInfo

from app.api import push as push_api
from app.models.actor import FilmTvReference, Monologue, MonologueFavorite, Play
from app.models.audition import Audition
from app.models.book import TonightPick
from app.models.organization import Organization
from app.models.practice import PracticeEntry
from app.models.actor import UserScript
from app.models.push import PushSend, PushToken
from app.models.search_log import MonologueView, SearchLog
from app.models.user import User
from app.models.user_event import UserEvent
from app.services import ghost_knock as ghost
from app.services import push, tonight
from tests.dbfixture import memory_db, restore

NY = ZoneInfo("America/New_York")
SEEN = datetime(2026, 11, 10, 22, 30, tzinfo=NY)


def naive(dt):
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def on_day(n, hour=19, minute=5):
    d = SEEN.date() + timedelta(days=n)
    return datetime(d.year, d.month, d.day, hour, minute, tzinfo=NY)


class Ghost(unittest.TestCase):
    def setUp(self):
        self.db, self.saved = memory_db([
            Organization, User, FilmTvReference, Play, Monologue, MonologueFavorite, SearchLog,
            MonologueView, TonightPick, PracticeEntry, PushToken, PushSend, UserEvent, UserScript, Audition,
        ])
        self.me = User(email="me@x.com", supabase_id="me", created_at=naive(SEEN))
        play = Play(title="Proof", author="David Auburn", source_type="play", genre="drama",
                    category="contemporary", copyright_status="copyrighted")
        self.db.add_all([self.me, play])
        self.db.flush()
        for i in range(3):
            self.db.add(Monologue(play_id=play.id, title=f"S{i}", character_name="CATHERINE",
                                  text="I have waited all evening. " * 10, word_count=50,
                                  estimated_duration_seconds=40, favorite_count=10 - i, view_count=0))
        self.db.flush()
        self.piece = self.db.query(Monologue).first()
        self.token = PushToken(user_id=self.me.id, token="ExponentPushToken[abc1234567]", tz="America/New_York",
                               created_at=naive(SEEN), updated_at=naive(SEEN))
        self.db.add(self.token)
        self.read(SEEN)
        tonight._pool_cache.clear()
        self.sent = []
        p = mock.patch.object(push, "send_expo",
                              side_effect=lambda m: (self.sent.extend(m), [{"status": "ok"} for _ in m])[1])
        p.start()
        self.addCleanup(p.stop)

    def tearDown(self):
        self.db.close()
        restore(self.saved)

    def read(self, when):
        self.db.add(MonologueView(monologue_id=self.piece.id, user_id=self.me.id, created_at=naive(when)))
        self.db.commit()

    def prefs(self, **kw):
        for k, v in kw.items():
            setattr(self.token, k, v)
        self.token.updated_at = naive(SEEN)
        self.db.commit()

    def days_knocked(self, upto=20, hour=19):
        out = []
        for n in range(upto):
            before = len(self.sent)
            for minute in (5, 20, 35, 50):
                ghost.run_ghost(self.db, now=on_day(n, hour, minute))
            self.assertLessEqual(len(self.sent) - before, 1)
            if len(self.sent) > before:
                out.append(n)
        return out

    def test_four_knocks_then_quiet(self):
        self.assertEqual(self.days_knocked(), [1, 2, 4, 7])
        self.assertEqual(self.sent[0]["title"], "I left the light on")
        self.assertEqual(self.sent[-1]["title"], "I'll stop knocking")
        self.assertEqual(self.sent[0]["data"]["monologueId"], str(self.piece.id))

    def test_weekly_gets_fewer(self):
        self.prefs(goal="weekly")
        self.assertEqual(self.days_knocked(), [2, 7])
        self.assertEqual(self.sent[0]["title"], "Time for a new one?")

    def test_the_hour_they_picked(self):
        self.prefs(knock_hour=9)
        self.assertEqual(ghost.run_ghost(self.db, now=on_day(1, 19))["due"], 0)
        self.assertEqual(ghost.run_ghost(self.db, now=on_day(1, 9))["sent"], 1)

    def test_coming_back_starts_over_with_a_new_line(self):
        ghost.run_ghost(self.db, now=on_day(1))
        self.read(on_day(1, 20))
        ghost.run_ghost(self.db, now=on_day(2))
        self.assertEqual([m["title"] for m in self.sent], ["I left the light on", "The stage is yours"])

    def test_in_today_no_knock(self):
        self.read(on_day(1, 8))
        self.assertEqual(ghost.run_ghost(self.db, now=on_day(1))["due"], 0)

    def test_an_email_we_sent_is_not_coming_back(self):
        self.db.add(UserEvent(user_id=self.me.id, event_name="email_sent", properties={}, created_at=naive(on_day(1, 14))))
        self.db.commit()
        self.assertEqual(ghost.run_ghost(self.db, now=on_day(1))["sent"], 1)

    def test_a_regular_gets_tonights_speech_on_day_one(self):
        for n in range(4):
            ghost.run_ghost(self.db, now=on_day(n + 1))
            self.read(on_day(n + 1, 21))
        self.assertEqual(len(self.sent), 4)
        self.assertEqual(self.sent[3]["title"], "Tonight's speech")

    def test_later_days_start_over(self):
        for i, key in enumerate("ab"):
            self.db.add(PushSend(user_id=self.me.id, kind=f"ghost_4_{key}", day=SEEN.date() - timedelta(days=60 - i)))
        self.db.commit()
        ghost.run_ghost(self.db, now=on_day(4))
        self.assertEqual(self.sent[0]["data"]["line"], "ghost_4_a")

    def test_an_audition_owns_its_eve_and_its_day(self):
        self.db.add(Audition(user_id=self.me.id, project="X", starts_at=on_day(2, 11).astimezone(timezone.utc)))
        self.db.commit()
        self.assertEqual(self.days_knocked(6), [4])

    def test_a_phone_that_signed_out(self):
        self.prefs(disabled_at=naive(SEEN))
        self.assertEqual(self.days_knocked(8), [])

    def test_turkish(self):
        self.me.ui_language = "tr"
        self.db.commit()
        ghost.run_ghost(self.db, now=on_day(1))
        self.assertEqual(self.sent[0]["title"], "Işığı açık bıraktım")

    def test_both_languages_have_every_line_and_no_dashes(self):
        shape = {k: set(v) for k, v in ghost.LINES["en"].items()}
        self.assertEqual(shape, {k: set(v) for k, v in ghost.LINES["tr"].items()})
        for book in ghost.LINES.values():
            for pool in book.values():
                for title, body in pool.values():
                    for ch in ("—", "–", " - "):
                        self.assertNotIn(ch, title + body)

    def test_registering_keeps_the_picks_until_the_phone_changes_hands(self):
        reg = lambda user, **kw: asyncio.run(push_api.register_token(
            push_api.TokenIn(token=self.token.token, tz="America/New_York", **kw), db=self.db, current_user=user))
        reg(self.me, hour=9, goal="daily")
        reg(self.me)
        self.assertEqual((self.token.knock_hour, self.token.goal), (9, "daily"))
        other = User(email="o@x.com", supabase_id="o")
        self.db.add(other)
        self.db.commit()
        reg(other)
        self.assertEqual((self.token.knock_hour, self.token.goal), (None, None))


if __name__ == "__main__":
    unittest.main()
