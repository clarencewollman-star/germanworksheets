"""Song numbers are the leading numbers of the owner's original MP3 filenames."""
from pathlib import PurePath
import re


def source_song_number(filename):
    """Return a positive number from the filename prefix, never a trailing take number."""
    name = PurePath(filename).name
    match = re.match(r"^(\d+)(?=[\s._(-])", name)
    number = int(match.group(1)) if match else 0
    return number if 0 < number <= 2**53 - 1 else None


def valid_song_number(number):
    return type(number) is int and 0 < number <= 2**53 - 1
