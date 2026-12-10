"""Recover published song numbers by exact file matches to the original recordings."""
import argparse
import hashlib
import json
from pathlib import Path

from song_numbers import source_song_number


PREFIX = "window.GermanWorksheetSongs = "


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.digest()


def backfill(root, outputs):
    catalog = outputs / "assets" / "song-catalog.js"
    songs = json.loads(catalog.read_text(encoding="utf8").strip().removeprefix(PREFIX).removesuffix(";"))
    by_size = {}
    for path in root.rglob("*.mp3"):
        if path.is_file() and source_song_number(path.name) is not None:
            by_size.setdefault(path.stat().st_size, []).append(path)
    cache = {}
    missing = []
    changed = 0
    for song in songs:
        installed = outputs / song["audio"]
        digest = checksum(installed)
        matches = []
        for path in by_size.get(installed.stat().st_size, []):
            if path not in cache:
                cache[path] = checksum(path)
            if cache[path] == digest:
                matches.append(path)
        numbers = {source_song_number(path.name) for path in matches}
        if len(numbers) != 1:
            print(f"CHECK {song['id']}: " + ("conflicting original numbers" if numbers else "no exact recording match"))
            missing.append(song["id"])
            continue
        number, = numbers
        if song.get("songNumber") != number:
            song["songNumber"] = number
            changed += 1
        print(f"{number}: {song['id']} ({len(matches)} exact original recording matches)")
    if changed:
        catalog.write_text(PREFIX + json.dumps(songs, ensure_ascii=False, indent=2) + ";\n", encoding="utf8")
    print(f"Verified {len(songs) - len(missing)} of {len(songs)} songs; updated {changed}.")
    return missing


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Original MP3 collection")
    parser.add_argument("--outputs", type=Path, default=Path("outputs"))
    args = parser.parse_args()
    if not args.root.is_dir():
        parser.error("The original MP3 folder does not exist.")
    if backfill(args.root, args.outputs):
        raise SystemExit(1)
