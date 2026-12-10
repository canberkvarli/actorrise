"""
Add ``push_tokens.knock_hour`` and ``push_tokens.goal``: the hour the actor
picked for the ghost light's knock, and what they said they are here for.

Idempotent (``IF NOT EXISTS``), both nullable. Run BEFORE the code that names
them is deployed.

    cd backend && uv run python scripts/add_push_prefs.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from app.core.database import SessionLocal
from sqlalchemy import text


def main():
    db = SessionLocal()
    try:
        db.execute(text(
            "ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS knock_hour INTEGER, "
            "ADD COLUMN IF NOT EXISTS goal VARCHAR(16)"
        ))
        db.commit()
        print("push_tokens.knock_hour and .goal ready")
    finally:
        db.close()


if __name__ == "__main__":
    main()
