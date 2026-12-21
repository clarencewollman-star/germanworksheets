"""Anonymous, daily aggregate usage counters. No visitor records or identifiers."""
from datetime import date, datetime, timedelta, timezone
import re


PAGES = {
    'home': 'Home', 'handwriting': 'Handwriting', 'flashcards': 'Flashcards',
    'alphabet-handwriting': 'Alphabet Handwriting',
    'reading': 'Sound blending', 'letter-find': 'Letter recognition',
    'bible': 'Luther Bible 1912', 'bible-lookup': 'Bible Lookup',
    'crossword': 'Crossword', 'wordsearch': 'Word search', 'bingo': 'Bingo',
    'packet': 'Packet Builder', 'text-converter': 'Text converter',
    'letter-projector': 'Letter projector', 'alphabetical-order': 'Alphabetical order',
    'syllable-practice': 'Syllable practice', 'letter-families': 'Letter families',
    'fibel': 'Fibel', 'song-projector': 'Song projector',
}
EVENTS = ('view', 'visit', 'create', 'pdf', 'word', 'powerpoint', 'song_play', 'project')
RANGES = (1, 7, 30, 90, 365)


def initialize(db):
    db.execute('''CREATE TABLE IF NOT EXISTS analytics_daily (
        day TEXT NOT NULL, page TEXT NOT NULL, event TEXT NOT NULL,
        count INTEGER NOT NULL CHECK(count >= 0), PRIMARY KEY(day, page, event)
    ) WITHOUT ROWID''')
    # One-use replay protection for delayed counts. No link to a visitor or tool.
    db.execute('''CREATE TABLE IF NOT EXISTS analytics_receipts (
        receipt TEXT PRIMARY KEY, day TEXT NOT NULL
    ) WITHOUT ROWID''')
    db.execute('CREATE INDEX IF NOT EXISTS receipt_days ON analytics_receipts(day)')


def validate(data):
    """Reject arbitrary strings/keys (including URLs, filenames or user text)."""
    if set(data) == {'page', 'event', 'visit', 'day', 'receipt'}:
        if not isinstance(data['receipt'], str) or not re.fullmatch('[a-f0-9]{32}', data['receipt']):
            return False
        try:
            day = date.fromisoformat(data['day'])
        except (TypeError, ValueError):
            return False
        if day.isoformat() != data['day'] or not 0 <= (today() - day).days < max(RANGES):
            return False
    elif set(data) != {'page', 'event', 'visit'}:
        return False
    page, event, visit = data['page'], data['event'], data['visit']
    if not isinstance(page, str) or page not in PAGES or type(visit) is not bool:
        return False
    if not isinstance(event, str) or event not in EVENTS or event == 'visit':
        return False
    if event in ('word', 'powerpoint') and page != 'text-converter':
        return False
    if event == 'song_play' and page != 'song-projector':
        return False
    if event == 'project' and page not in ('bible', 'fibel', 'letter-projector'):
        return False
    if event == 'pdf' and page not in ('handwriting', 'alphabet-handwriting', 'flashcards', 'reading', 'letter-find',
                                      'bible-lookup', 'crossword', 'wordsearch', 'bingo', 'packet',
                                      'text-converter', 'alphabetical-order', 'syllable-practice',
                                      'letter-families', 'fibel'):
        return False
    if event == 'create' and page not in ('letter-find', 'bible-lookup', 'crossword', 'wordsearch',
                                         'packet', 'alphabetical-order', 'syllable-practice'):
        return False
    return True


def today():
    return datetime.now(timezone.utc).date()


def record(db, data):
    day = data.get('day', today().isoformat())
    if 'receipt' in data:
        cutoff = (today() - timedelta(days=max(RANGES))).isoformat()
        db.execute('DELETE FROM analytics_receipts WHERE day <= ?', (cutoff,))
        if not db.execute('INSERT OR IGNORE INTO analytics_receipts VALUES (?, ?)',
                          (data['receipt'], day)).rowcount:
            return
    events = [data['event']]
    if data['visit']:
        events.append('visit')
    db.executemany('''INSERT INTO analytics_daily(day,page,event,count) VALUES (?,?,?,1)
        ON CONFLICT(day,page,event) DO UPDATE SET count=count+1''',
        [(day, data['page'], event) for event in events])


def summary(db, days):
    end = today()
    start = end - timedelta(days=days - 1)
    empty = lambda: dict.fromkeys(EVENTS, 0)
    totals = empty()
    daily = {(start + timedelta(days=i)).isoformat(): empty() for i in range(days)}
    pages = {page: empty() for page in PAGES}
    for row in db.execute('SELECT day,page,event,count FROM analytics_daily WHERE day BETWEEN ? AND ?',
                          (start.isoformat(), end.isoformat())):
        day, page, event, count = row
        if page not in pages or event not in totals:
            continue
        totals[event] += count
        daily[day][event] += count
        pages[page][event] += count
    return {'start': start.isoformat(), 'end': end.isoformat(), 'timezone': 'UTC', 'totals': totals,
            'daily': [{'day': day, **counts} for day, counts in daily.items()],
            'pages': [{'name': PAGES[page], 'page': page, **counts} for page, counts in pages.items() if any(counts.values())]}
