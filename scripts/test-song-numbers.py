"""Verify source numbering survives renaming and reimport without speech models."""
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from song_numbers import source_song_number, valid_song_number


def module(filename):
    spec = importlib.util.spec_from_file_location(filename, Path(__file__).with_name(filename))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


stager = module("stage-song-queue.py")
importer = module("import-songs.py")
backfill = module("backfill-song-numbers.py")
assert source_song_number("207 Wenn endlich eh es Zion meint 2.mp3") == 207
assert source_song_number("8 O Sünder thu dich bekehren (1).mp3") == 8
assert source_song_number("001 - Tune.mp3") == 1
assert source_song_number("O Sünder thu dich bekehren (1).mp3") is None
assert source_song_number("0 Tune.mp3") is None
assert not valid_song_number(True)
prefix = importer.CATALOG_PREFIX

with TemporaryDirectory() as tmp:
    base = Path(tmp)
    source = base / "original"
    source.mkdir()
    original = source / "207 Tune 2.mp3"
    original.write_bytes(b"recording")
    (source / "207 Tune copy.mp3").write_bytes(original.read_bytes())
    (source / "208 Different tune.mp3").write_bytes(b"no match!")
    manifest = base / "export.json"
    manifest.write_text(json.dumps({"schema": 1, "songs": [{
        "state": "ready", "id": 77, "revision": 2, "title": "Tune", "lyrics": "Eine Zeile.",
        "filePath": "original/" + original.name, "size": original.stat().st_size,
        "sourceFolder": str(source),
    }]}), encoding="utf8")
    outputs = base / "outputs"
    assets = outputs / "assets"
    (assets / "songs").mkdir(parents=True)
    catalog = assets / "song-catalog.js"
    catalog.write_text(prefix + "[];\n", encoding="utf8")
    staged = stager.stage(manifest, base / "staged", assets=assets)
    assert staged[0]["songId"] == "tune" and staged[0]["songNumber"] == 207
    assert (base / "staged" / "tune.mp3").read_bytes() == original.read_bytes()
    song = {"id": "tune", "title": "Tune", "audio": "assets/songs/tune.mp3", "image": "assets/songs/example.jpg"}
    importer.apply_staged_song_number(song, {"tune": staged[0]})
    assert song["songNumber"] == 207
    importer.apply_staged_song_number(song, {"tune": {}})
    assert "songNumber" not in song

    # Existing installed audio has no number in its normalized filename.
    (assets / "songs" / "tune.mp3").write_bytes(original.read_bytes())
    catalog.write_text(prefix + json.dumps([song]) + ";\n", encoding="utf8")
    assert backfill.backfill(source, outputs) == []
    installed = json.loads(catalog.read_text(encoding="utf8").strip().removeprefix(prefix).removesuffix(";"))
    assert installed[0]["songNumber"] == 207
    review = base / "review"
    review.mkdir()
    (review / "tune.mp3").write_bytes(original.read_bytes())
    (review / "example.jpg").write_bytes(b"picture")
    (review / "tune.song.json").write_text(json.dumps({"approved": True, "song": song}), encoding="utf8")
    importer.install_drafts(review, assets)
    installed = json.loads(catalog.read_text(encoding="utf8").strip().removeprefix(prefix).removesuffix(";"))
    assert installed[0]["songNumber"] == 207
    # Two distinct numbers for the same audio must not silently overwrite it.
    (source / "999 Other number.mp3").write_bytes(original.read_bytes())
    assert backfill.backfill(source, outputs) == ["tune"]
    installed = json.loads(catalog.read_text(encoding="utf8").strip().removeprefix(prefix).removesuffix(";"))
    assert installed[0]["songNumber"] == 207

print("PASS: leading MP3 numbers, duplicate files, staging, exact backfill and reimport preservation.")
