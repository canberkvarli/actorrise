"""The line an actor is waiting on is voiced before a guessed one."""
import threading
import unittest

from app.services.rehearsal.line_queue import LineQueue

ROOM = lambda: 0.0  # noqa: E731  the minute has room to spare
FULL = lambda: 12.0  # noqa: E731  it does not, for 12 seconds


class LineQueueTest(unittest.TestCase):
    def test_a_waited_line_goes_before_the_guessed_ones(self):
        q = LineQueue()
        q.put(["a", "b", "c"], {"a": 1, "b": 2, "c": 3})
        q.put(["d"], {"d": 4}, waiting=True)
        self.assertEqual([q.take(ROOM)[0] for _ in range(4)], ["d", "a", "b", "c"])

    def test_polling_for_a_guessed_line_moves_it_up(self):
        q = LineQueue()
        q.put(["a", "b", "c"], {"a": 1, "b": 2, "c": 3})
        self.assertTrue(q.promote("c"))
        self.assertFalse(q.promote("zzz"))
        self.assertEqual(q.take(ROOM), ("c", 3))
        self.assertEqual(len(q), 2)

    def test_a_guessed_line_waits_while_the_minute_is_nearly_spent(self):
        q = LineQueue()
        q.put(["a"], {"a": 1})
        self.assertEqual(q.next(FULL), (None, 12.0))
        q.put(["d"], {"d": 4}, waiting=True)
        self.assertEqual(q.next(FULL), (("d", 4), 0.0))

    def test_a_line_is_queued_once_and_asking_for_it_makes_it_waited(self):
        q = LineQueue()
        q.put(["a", "b"], {"a": 1, "b": 2})
        q.put(["b"], {"b": 2}, waiting=True)
        q.put(["b"], {"b": 2})
        self.assertEqual([q.take(ROOM)[0], q.take(ROOM)[0]], ["b", "a"])
        self.assertEqual(q.next(ROOM), (None, None))

    def test_take_wakes_for_a_waited_line_while_guessed_ones_are_held(self):
        q = LineQueue()
        q.put(["a"], {"a": 1})
        got = []
        t = threading.Thread(target=lambda: got.append(q.take(FULL)))
        t.start()
        q.put(["d"], {"d": 4}, waiting=True)
        t.join(2)
        self.assertEqual(got, [("d", 4)])


if __name__ == "__main__":
    unittest.main()
