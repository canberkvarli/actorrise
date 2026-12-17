from types import SimpleNamespace

from app.services.script_original import original_of


def _script(**kw):
    base = dict(title="Almost a Therapist", original_filename="a.docx", file_type="txt", source_text=None, raw_text=None)
    return SimpleNamespace(**{**base, **kw})


def test_the_whole_script_when_it_was_kept():
    got = original_of(_script(source_text="EPISODE 1\n\nMARK: What?", raw_text="MARK: What?"))
    assert got["text"] == "EPISODE 1\n\nMARK: What?"
    assert got["whole"] is True
    assert got["filename"] == "a.docx"


def test_the_part_that_was_read_when_the_whole_was_not_kept():
    got = original_of(_script(raw_text="MARK: What?"))
    assert got["text"] == "MARK: What?"
    assert got["whole"] is False


def test_nothing_kept_is_none():
    assert original_of(_script()) is None
    assert original_of(_script(source_text="  ", raw_text="")) is None
