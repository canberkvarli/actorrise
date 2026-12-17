"""The script as it came in, for the actor who brought it.

The reader cuts a script into scenes and now and then gets one wrong: a line
given to the wrong part, a scene split in two. The way to check is the page
itself. The uploaded file is not kept (only its text is), so the original is
that text: the whole script when it was kept (`source_text`), or the part that
was read (`raw_text`) for an older or picked upload.
"""
from typing import Optional


def original_of(script) -> Optional[dict]:
    """What to show for "the original", or None when nothing was kept."""
    whole = (getattr(script, "source_text", None) or "").strip()
    part = (getattr(script, "raw_text", None) or "").strip()
    text = whole or part
    if not text:
        return None
    return {
        "title": script.title,
        "filename": script.original_filename,
        "file_type": script.file_type,
        # False: only the scenes that were picked were read, and this is their text.
        "whole": bool(whole),
        "text": text,
    }
