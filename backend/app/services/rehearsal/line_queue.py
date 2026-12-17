"""The order partner lines are voiced in.

One thread voices lines, and Gemini allows about nine a minute. Opening a
scene asks for the lines of the part the actor will most likely not play, a
guess made before there is a cast. Those used to stand in one line with the
lines an actor was waiting on, first come first served: on 2026-12-17 an
actor who took the other part waited behind 13 to 45 guessed lines, one to
five minutes on the warm-up screen, and left after thirty seconds, twice.

So there are two lines here. A line an actor is waiting on (asked for by
POST /audio, or polled by GET /audio/{key}) goes first, always. A guessed
line goes when nothing is waiting, and only while the minute has room to
spare, so the next waiting line never finds the minute already spent.
"""
from __future__ import annotations

import threading
from collections import OrderedDict
from typing import Callable

# Slots of the per-minute limit a guessed line may not take.
HELD_BACK = 3


class LineQueue:
    def __init__(self) -> None:
        self._waiting: "OrderedDict[str, object]" = OrderedDict()
        self._guessed: "OrderedDict[str, object]" = OrderedDict()
        self._cond = threading.Condition()

    def put(self, keys: list[str], line_for: dict, waiting: bool = False) -> None:
        with self._cond:
            for key in keys:
                if waiting:
                    self._guessed.pop(key, None)
                    self._waiting.setdefault(key, line_for[key])
                elif key not in self._waiting:
                    self._guessed.setdefault(key, line_for[key])
            self._cond.notify()

    def promote(self, key: str) -> bool:
        """An actor is polling for this line: it is waited on now."""
        with self._cond:
            line = self._guessed.pop(key, None)
            if line is None:
                return False
            self._waiting[key] = line
            self._cond.notify()
            return True

    def next(self, spare_in: Callable[[], float]) -> tuple[tuple[str, object] | None, float | None]:
        """The line to voice now, or (None, seconds to wait); None seconds is
        until something is put. Does not block."""
        with self._cond:
            return self._next(spare_in)

    def _next(self, spare_in):
        if self._waiting:
            return self._waiting.popitem(last=False), 0.0
        if not self._guessed:
            return None, None
        wait = spare_in()
        if wait > 0:
            return None, wait
        return self._guessed.popitem(last=False), 0.0

    def take(self, spare_in: Callable[[], float]) -> tuple[str, object]:
        """Block until there is a line to voice."""
        with self._cond:
            while True:
                item, wait = self._next(spare_in)
                if item is not None:
                    return item
                self._cond.wait(wait)

    def __len__(self) -> int:
        with self._cond:
            return len(self._waiting) + len(self._guessed)
