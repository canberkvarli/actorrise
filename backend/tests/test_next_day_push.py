"""The day-two push: one knock, once ever, 20 to 28 hours after an app actor's
first read or save, only if they have not been back, never at night, never to
a phone that signed out, and the words never name the piece."""

import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock
from zoneinfo import ZoneInfo

from app.models.actor import FilmTvReference, Monologue, MonologueFavorite, Play
from app.models.book import TonightPick
from app.models.organization import Organization
from app.models.practice import PracticeEntry
from app.models.push import PushSend, PushToken
from app.models.search_log import MonologueView, SearchLog
from app.models.user import User
from app.models.user_event import UserEvent
from app.services import push, tonight
from tests.dbfixture import memory_db, restore

NY = "America/New_York"


def at_local(hour: int, tz: str = NY) -> datetime:
    z = ZoneInfo(tz)
    now = datetime.now(z)
    return datetime(now.year, now.month, now.day, hour, 5, tzinfo=z).astimezone(timezone.utc)


def naive(dt: datetime) -> datetime:
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


class NextDay(unittest.TestCase):
    def setUp(self):
        self.db, self.saved = memory_db([
            Organization, User, FilmTvReference, Play, Monologue, MonologueFavorite, SearchLog,
            MonologueView, TonightPick, PracticeEntry, PushToken, PushSend, UserEvent,
        ])
        self.now = at_local(12)
        self.first = self.now - timedelta(hours=22)
        self.me = User(email="me@x.com", supabase_id="me", created_at=naive(self.first))
        self.db.add(self.me)
        self.db.flush()
        play = Play(title="Proof", author="David Auburn", source_type="play", genre="drama",
                    category="contemporary", copyright_status="copyrighted")
        self.db.add(play)
        self.db.flush()
        for i in range(3):
            self.db.add(Monologue(play_id=play.id, title=f"S{i}", character_name="CATHERINE",
                                  text="I have waited all evening. " * 10, word_count=50,
                                  estimated_duration_seconds=40, favorite_count=10 - i, view_count=0))
        self.db.flush()
        self.piece = self.db.query(Monologue).first()
        self.token = PushToken(user_id=self.me.id, token="ExponentPushToken[abc1234567]", tz=NY,
                               created_at=naive(self.first + timedelta(minutes=5)),
                               updated_at=naive(self.first + timedelta(minutes=5)))
        self.db.add(self.token)
        self.read(self.first)
        self.db.commit()
        tonight._pool_cache.clear()
        self.sent = []
        p = mock.patch.object(push, "send_expo",
                              side_effect=lambda msgs: (self.sent.extend(msgs), [{"status": "ok"} for _ in msgs])[1])
        p.start()
        self.addCleanup(p.stop)

    def tearDown(self):
        self.db.close()
        restore(self.saved)

    def read(self, when: datetime):
        self.db.add(MonologueView(monologue_id=self.piece.id, user_id=self.me.id, created_at=naive(when)))
        self.db.commit()

    def test_knocks_once_with_words_that_name_nothing(self):
        stats = push.run_next_day(self.db, now=self.now)
        self.assertEqual(stats["sent"], 1)
        msg = self.sent[0]
        self.assertEqual((msg["title"], msg["body"]), push.NEXT_DAY_COPY["en"])
        for word in ("Proof", "Catherine", "CATHERINE", "S0"):
            self.assertNotIn(word, msg["title"] + msg["body"])
        self.assertEqual(msg["data"]["monologueId"], str(self.piece.id))
        # Fifteen minutes on, and the next morning: never again.
        push.run_next_day(self.db, now=self.now + timedelta(minutes=15))
        push.run_next_day(self.db, now=self.now + timedelta(hours=5))
        self.assertEqual(len(self.sent), 1)

    def test_once_ever_even_on_another_day(self):
        self.db.add(PushSend(user_id=self.me.id, kind=push.KIND_NEXT_DAY,
                             day=(self.now - timedelta(days=40)).date()))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_only_twenty_to_twenty_eight_hours_after_the_first_read(self):
        self.assertEqual(push.run_next_day(self.db, now=self.first + timedelta(hours=19))["due"], 0)
        self.assertEqual(push.run_next_day(self.db, now=self.first + timedelta(hours=29))["due"], 0)
        self.assertEqual(self.sent, [])

    def test_a_save_counts_as_first_day_activity(self):
        self.db.query(MonologueView).delete()
        self.db.add(MonologueFavorite(user_id=self.me.id, monologue_id=self.piece.id, created_at=naive(self.first)))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["sent"], 1)

    def test_nothing_read_or_saved_no_knock(self):
        self.db.query(MonologueView).delete()
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_more_reads_on_day_one_still_knock(self):
        self.read(self.first + timedelta(hours=3))
        self.assertEqual(push.run_next_day(self.db, now=self.now)["sent"], 1)

    def test_came_back_with_a_read(self):
        self.read(self.first + timedelta(hours=15))
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_came_back_by_opening_the_app(self):
        # The app re-registers its token on every launch.
        self.token.updated_at = naive(self.first + timedelta(hours=18))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_came_back_with_an_app_event(self):
        self.db.add(UserEvent(user_id=self.me.id, event_name="app_paywall_viewed",
                              properties={}, created_at=naive(self.first + timedelta(hours=14))))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_a_signed_out_phone_is_not_knocked(self):
        self.token.disabled_at = naive(self.first + timedelta(hours=1))
        self.token.updated_at = naive(self.first + timedelta(hours=1))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=self.now)["due"], 0)

    def test_never_at_night(self):
        late = at_local(23)
        self.read(late - timedelta(hours=22))
        self.db.query(MonologueView).filter(MonologueView.created_at < naive(late - timedelta(hours=23))).delete()
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=late)["due"], 0)

    def test_turkish_ui_gets_turkish_words(self):
        self.me.ui_language = "tr"
        self.db.commit()
        push.run_next_day(self.db, now=self.now)
        self.assertEqual((self.sent[0]["title"], self.sent[0]["body"]), push.NEXT_DAY_COPY["tr"])

    def test_the_copy_has_no_dashes(self):
        for title, body in push.NEXT_DAY_COPY.values():
            for ch in ("—", "–", " - "):
                self.assertNotIn(ch, title + body)

    def test_tonights_speech_does_not_knock_the_same_day(self):
        seven = at_local(19)
        self.db.query(MonologueView).delete()
        self.read(seven - timedelta(hours=22))
        self.token.updated_at = naive(seven - timedelta(hours=22))
        self.db.commit()
        self.assertEqual(push.run_next_day(self.db, now=seven)["sent"], 1)
        push.run_tonight(self.db, now=seven)
        self.assertEqual(len(self.sent), 1)


if __name__ == "__main__":
    unittest.main()
