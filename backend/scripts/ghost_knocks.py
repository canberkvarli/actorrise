"""The ghost light's knocks (services/ghost_knock.py): read the lines, or turn them on or off.

    cd backend && uv run python scripts/ghost_knocks.py lines   # every line, no database
    cd backend && uv run python scripts/ghost_knocks.py on|off  # writes app_settings; the server reads it within 15 minutes
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))


def main() -> int:
    what = sys.argv[1] if len(sys.argv) > 1 else "lines"
    if what == "lines":
        from app.services.ghost_knock import LINES
        for lang, book in LINES.items():
            for (step, goal), pool in book.items():
                for title, body in pool.values():
                    print(f"{lang}  day {step}{' ' + goal if goal else ''}: {title} / {body}")
        return 0
    if what not in ("on", "off"):
        print(__doc__)
        return 1
    from app.core.database import SessionLocal
    from app.services import app_settings
    db = SessionLocal()
    try:
        app_settings.set_bool(db, app_settings.GHOST_KNOCKS_ENABLED, what == "on")
        print(f"ghost knocks {what}")
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
