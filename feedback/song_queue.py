"""Admin-only song preparation metadata. This module never receives MP3 bytes."""
import json
from pathlib import Path, PurePosixPath
import re
import time
import unicodedata

STATES = ('draft', 'ready', 'processed', 'skipped')


class QueueError(Exception):
    def __init__(self, code, message):
        self.code, self.message = code, message


def initialize(db):
    db.execute('''CREATE TABLE IF NOT EXISTS song_queue (
        id INTEGER PRIMARY KEY,
        file_path TEXT NOT NULL UNIQUE,
        source_folder TEXT NOT NULL DEFAULT '',
        file_size INTEGER NOT NULL,
        modified INTEGER NOT NULL,
        title TEXT NOT NULL,
        lyrics TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT 'draft',
        revision INTEGER NOT NULL DEFAULT 1,
        updated INTEGER NOT NULL
    )''')


def text(value, limit, label):
    if not isinstance(value, str) or len(value) > limit or '\x00' in value:
        raise QueueError(400, f'Check the {label} field.')
    return value.strip()


def relative_path(value):
    value = text(value, 1000, 'recording filename')
    segments = value.split('/')
    if (len(segments) < 2 or any(not part or part in ('.', '..') or
            re.search(r'[\\:\x00-\x1f]', part) for part in segments) or not value.lower().endswith('.mp3')):
        raise QueueError(400, 'Choose MP3 recordings inside a folder.')
    return value


def derived_title(path):
    stem = PurePosixPath(path).stem
    stem = re.sub(r'^\s*\d+\s*[-_.:]?\s*', '', stem)
    stem = re.sub(r'\s+\d+\s*$', '', stem)
    return (stem.replace('_', ' ').strip() or PurePosixPath(path).stem)[:250]


def key(value):
    value = unicodedata.normalize('NFKD', value.casefold()).replace('ß', 'ss')
    return ''.join(c for c in value if c.isalnum())


def lyric_key(value):
    return key(re.sub(r'^\s*\d+\.\s*', '', value, flags=re.M))


def publications(assets):
    """Match a recording already published by its title and exact byte length."""
    try:
        raw = (assets / 'song-catalog.js').read_text(encoding='utf8').strip()
        songs = json.loads(raw.removeprefix('window.GermanWorksheetSongs = ').removesuffix(';'))
        items = {}
        for song in songs:
            audio = assets / 'songs' / Path(song['audio']).name
            if audio.is_file():
                lyrics = '\n\n'.join(f'{i+1}. ' + '\n'.join(lines)
                                      for i, lines in enumerate(song['lyrics']))
                items[(key(song['title']), audio.stat().st_size)] = {'id': song['id'], 'lyrics': lyrics}
        return items
    except (OSError, ValueError, KeyError, TypeError):
        return {}


def matching(row, published):
    return published.get((key(row['title']), row['file_size']))


def serialize(row, published):
    item = dict(row)
    match = matching(item, published)
    # A refreshed, published catalog is proof that these same lyrics were processed.
    # Do not discard revised lyrics that the owner intentionally prepared for another run.
    if match and item['state'] == 'ready' and lyric_key(item['lyrics']) == lyric_key(match['lyrics']):
        item['state'] = 'processed'
    item['publishedId'] = match['id'] if match else None
    return {'id': item['id'], 'filePath': item['file_path'], 'sourceFolder': item['source_folder'],
            'size': item['file_size'], 'modified': item['modified'], 'title': item['title'],
            'lyrics': item['lyrics'], 'state': item['state'], 'revision': item['revision'],
            'publishedId': item['publishedId'], 'updated': item['updated']}


def listing(db, assets):
    published = publications(assets)
    return {'songs': [serialize(row, published) for row in
                      db.execute('SELECT * FROM song_queue ORDER BY file_path COLLATE NOCASE')]}


def add_files(db, data, assets):
    folder = text(data.get('sourceFolder', ''), 1000, 'local folder location')
    files = data.get('files')
    if not isinstance(files, list) or not 1 <= len(files) <= 5000:
        raise QueueError(400, 'Choose a folder containing between 1 and 5,000 MP3 recordings.')
    validated = {}
    for item in files:
        if not isinstance(item, dict):
            raise QueueError(400, 'Invalid recording information.')
        path = relative_path(item.get('filePath'))
        size, modified = item.get('size'), item.get('modified')
        if type(size) is not int or not 0 < size <= 100_000_000_000 or type(modified) is not int or not 0 <= modified <= 10**14:
            raise QueueError(400, 'Invalid recording metadata.')
        validated[path] = (size, modified)
    if db.execute('SELECT count(*) FROM song_queue').fetchone()[0] + len(validated) > 15000:
        raise QueueError(400, 'This song list is too large.')
    published = publications(assets)
    added = 0
    now = int(time.time())
    for path, (size, modified) in validated.items():
        old = db.execute('SELECT * FROM song_queue WHERE file_path=?', (path,)).fetchone()
        if old:
            # Re-selecting the folder must not erase work.
            if old['file_size'] != size or old['modified'] != modified or (folder and folder != old['source_folder']):
                state = old['state']
                if old['file_size'] != size and state == 'processed':
                    state = 'draft'
                db.execute('UPDATE song_queue SET file_size=?,modified=?,source_folder=?,state=?,revision=revision+1,updated=? WHERE id=?',
                           (size, modified, folder or old['source_folder'], state, now, old['id']))
            continue
        title = derived_title(path)
        match = published.get((key(title), size))
        db.execute('INSERT INTO song_queue(file_path,source_folder,file_size,modified,title,lyrics,state,updated) VALUES (?,?,?,?,?,?,?,?)',
                   (path, folder, size, modified, title, match['lyrics'] if match else '',
                    'processed' if match else 'draft', now))
        added += 1
    return {'added': added, 'total': len(validated)}


def update(db, data, assets):
    identifier, revision = data.get('id'), data.get('revision')
    if type(identifier) is not int or type(revision) is not int:
        raise QueueError(400, 'Select a recording first.')
    title = text(data.get('title'), 250, 'song title')
    lyrics = text(data.get('lyrics', ''), 30000, 'lyrics')
    state = data.get('state')
    if not title or state not in STATES:
        raise QueueError(400, 'Enter a title and choose a valid status.')
    if state in ('ready', 'processed') and not lyrics:
        raise QueueError(400, 'Enter the lyrics before marking this song ready or processed.')
    result = db.execute('UPDATE song_queue SET title=?,lyrics=?,state=?,revision=revision+1,updated=? WHERE id=? AND revision=?',
                        (title, lyrics, state, int(time.time()), identifier, revision))
    if not result.rowcount:
        raise QueueError(409, 'This recording was changed elsewhere. Refresh before saving again.')
    return serialize(db.execute('SELECT * FROM song_queue WHERE id=?', (identifier,)).fetchone(), publications(assets))
