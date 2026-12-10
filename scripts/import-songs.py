"""Offline batch preparation for the German Worksheets Song Projector.

Pair each MP3 with a UTF-8 TXT file of the words as sung, with blank lines
between verses. Produce reviewable draft data; never upload or publish.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import sys
import unicodedata
from functools import lru_cache
from pathlib import Path
from song_numbers import source_song_number, valid_song_number

RATE = 16000
MODEL_SPECS = (
    ('ctc-model', 'XDcobra/wav2vec2-large-xlsr-53-german-ONNX', 'onnx/model_int8.onnx', '<pad>'),
    ('ctc-base', 'Rafaelmstori/wav2vec2-base-german-cv9-onnx', 'model_quantized.onnx', '[PAD]'),
)
CATALOG_PREFIX = 'window.GermanWorksheetSongs = '


def read_lyrics(path):
    text = unicodedata.normalize('NFC', path.read_text(encoding='utf-8-sig'))
    title = None
    lines = text.splitlines()
    while lines and not lines[0].strip():
        lines.pop(0)
    if lines and lines[0].lower().startswith('title:'):
        title = lines.pop(0).split(':', 1)[1].strip()
    verses, verse = [], []
    for line in lines:
        line = ' '.join(line.split())
        number = re.match(r'^(?:Vers\s*)?\d+\.\s*', line, flags=re.I)
        if not line or number:
            if verse:
                verses.append(verse)
                verse = []
            if not line:
                continue
            line = line[number.end():].strip()
        if line:
            verse.append(line)
    if verse:
        verses.append(verse)
    if not verses:
        raise ValueError('No lyrics found')
    return title or verses[0][0].rstrip(',;.!?'), verses


def slugify(text):
    text = text.lower().translate(str.maketrans({'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss'}))
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-') or 'song'


def decode_audio(path):
    import av
    import numpy as np
    with av.open(str(path)) as source:
        sampler = av.AudioResampler(format='fltp', layout='mono', rate=RATE)
        chunks = [part.to_ndarray().reshape(-1) for frame in source.decode(audio=0)
                  for part in sampler.resample(frame)]
        chunks.extend(part.to_ndarray().reshape(-1) for part in sampler.resample(None))
    return np.concatenate(chunks).astype(np.float32)


def voice_phrases(samples):
    """Locate natural breathing pauses; do not cut between individual notes."""
    import numpy as np
    step = RATE // 50
    frames = samples[:len(samples) // step * step].reshape(-1, step)
    db = 20 * np.log10(np.maximum(np.sqrt(np.mean(frames ** 2, axis=1)), 1e-8))
    threshold = min(-24.0, max(-48.0, float(np.percentile(db, 80)) - 22.0))
    active = np.flatnonzero(db > threshold)
    if not active.size:
        raise ValueError('No audible singing detected')
    breaks = np.flatnonzero(np.diff(active) > 15)
    starts = np.r_[active[0], active[breaks + 1]]
    ends = np.r_[active[breaks], active[-1]]
    phrases = [(a / 50, (b + 1) / 50) for a, b in zip(starts, ends) if b - a >= 15]
    if not phrases:
        raise ValueError('No usable phrases detected')
    return phrases


class SpeechModel:
    def __init__(self, root, spec):
        import onnxruntime as ort
        directory, _, filename, pad = spec
        self.directory = directory
        self.vocab = json.loads((root / directory / 'vocab.json').read_text(encoding='utf-8'))
        self.blank = self.vocab[pad]
        options = ort.SessionOptions()
        options.intra_op_num_threads = 8
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(str(root / directory / filename),
                                            sess_options=options, providers=['CPUExecutionProvider'])

    def logits(self, samples, start, end):
        import numpy as np
        audio = samples[round(start * RATE):round(end * RATE)]
        audio = ((audio - audio.mean()) / max(float(audio.std()), 1e-5)).astype(np.float32)[None]
        inputs = {self.session.get_inputs()[0].name: audio}
        if len(self.session.get_inputs()) > 1:
            inputs[self.session.get_inputs()[1].name] = np.ones_like(audio, dtype=np.int64)
        logits = self.session.run(None, inputs)[0][0]
        logp = logits - np.max(logits, axis=1, keepdims=True)
        logp -= np.log(np.sum(np.exp(logp), axis=1, keepdims=True))
        return logp, start + np.arange(len(logp)) * .02 + .0125

    def target(self, words):
        chars, spans = [], []
        for word in words:
            normalized = word.lower().replace('ß', 'ss' if 'ß' not in self.vocab else 'ß')
            normalized = ''.join(ch for ch in normalized if ch.isalpha() and ch in self.vocab)
            if not normalized:
                raise ValueError(f'Cannot align word: {word!r}. Use written German words.')
            if chars:
                chars.append(self.vocab['|'])
            spans.append((len(chars), len(chars) + len(normalized)))
            chars.extend(self.vocab[ch] for ch in normalized)
        return chars, spans

    def align(self, frames, words):
        """CTC Viterbi alignment of the supplied text, never ASR replacement."""
        import numpy as np
        logp, times = frames
        target, spans = self.target(words)
        if len(logp) < len(target) + sum(a == b for a, b in zip(target, target[1:])):
            return None
        states = np.full(len(target) * 2 + 1, self.blank, dtype=np.int32)
        states[1::2] = target
        n, k = len(logp), len(states)
        dp = np.full(k, -1e9, dtype=np.float32)
        dp[0] = logp[0, self.blank]
        dp[1] = logp[0, target[0]]
        back = np.zeros((n, k), dtype=np.int8)
        skip = np.r_[False, False, (states[2:] != states[:-2]) & (states[2:] != self.blank)]
        for t in range(1, n):
            first = np.r_[-1e9, dp[:-1]]
            second = np.r_[-1e9, -1e9, dp[:-2]]
            second[~skip] = -1e9
            choices = np.stack((dp, first, second))
            back[t] = np.argmax(choices, axis=0)
            dp = np.max(choices, axis=0) + logp[t, states]
        j = k - 1 if dp[-1] > dp[-2] else k - 2
        cost = float(-dp[j] + np.sum(np.max(logp, axis=1)))
        path = np.empty(n, dtype=np.int32)
        for t in range(n - 1, -1, -1):
            path[t] = j
            j -= int(back[t, j])
        starts, ends, confidence = [], [], []
        for i, ch in enumerate(target):
            ids = np.flatnonzero(path == i * 2 + 1)
            if not ids.size:
                return None
            starts.append(float(times[ids[0]]))
            ends.append(float(times[ids[-1]] + .02))
            confidence.append(float(np.exp(logp[ids, ch]).max()))
        return cost, [{'start': starts[a], 'end': ends[b - 1],
                       'confidence': sum(confidence[a:b]) / (b - a)}
                      for a, b in spans]


def combine(frames):
    import numpy as np
    return np.concatenate([f[0] for f in frames]), np.concatenate([f[1] for f in frames])


def line_words(verses):
    lines = []
    for v, verse in enumerate(verses):
        for r, line in enumerate(verse):
            lines.append([{'verse': v, 'row': r, 'word': w, 'text': word}
                          for w, word in enumerate(line.split())])
    return lines


def syllables(words):
    return sum(max(1, len(re.findall(r'[aeiouäöüy]+', w['text'].lower()))) for w in words)


def align_with_repeats(models, model_frames, words, suspicious):
    """Propose an omitted repeat only when both speech models support it."""
    spoken = [w['text'] for w in words]
    aligned = [model.align(frames, spoken) for model, frames in zip(models, model_frames)]
    if any(a is None for a in aligned):
        raise ValueError('Speech models could not align the same text')
    if not suspicious:
        return words, aligned, None
    best = None
    last_row = [w for w in words if (w['verse'], w['row']) == (words[-1]['verse'], words[-1]['row'])]
    for count in range(1, min(7, len(last_row)) + 1):
        repeat = last_row[-count:]
        variant = words + repeat
        proposal = [model.align(frames, [w['text'] for w in variant])
                    for model, frames in zip(models, model_frames)]
        if any(a is None for a in proposal):
            continue
        improvements = [base[0] - new[0] for base, new in zip(aligned, proposal)]
        # Guard against mistaking a long held note for another word.
        repeat_conf = min(sum(w['confidence'] for w in r[1][-count:]) / count for r in proposal)
        if min(improvements) > 9 + 2 * count and repeat_conf >= .26:
            merit = sum(improvements) - 4 * count
            if best is None or merit > best[0]:
                best = merit, variant, proposal, ' '.join(w['text'] for w in repeat)
    if best:
        return best[1], best[2], best[3]
    return words, aligned, None


def map_phrases(model, frames, lines, phrases):
    """Map lyric lines to sung phrases, allowing connected or split lines."""
    n, m = len(phrases), len(lines)
    @lru_cache(maxsize=None)
    def candidate(i, j, pcount, lcount):
        words = [w for line in lines[j:j + lcount] for w in line]
        mapping = model.align(combine(frames[i:i + pcount]), [w['text'] for w in words])
        if mapping is None:
            return None
        # A penalty for joining lines/phrases encourages natural breath boundaries.
        return mapping[0] + 9 * (pcount + lcount - 2)
    @lru_cache(maxsize=None)
    def solve(i, j):
        if i == n and j == m:
            return 0, []
        if i >= n or j >= m:
            return math.inf, []
        options = []
        if n <= m:
            for lcount in range(1, min(3, m - j) + 1):
                if (n - i - 1) <= (m - j - lcount) <= 3 * (n - i - 1):
                    options.append((1, lcount))
        else:
            for pcount in range(1, min(3, n - i) + 1):
                if (m - j - 1) <= (n - i - pcount) <= 3 * (m - j - 1):
                    options.append((pcount, 1))
        best = (math.inf, [])
        for pcount, lcount in options:
            here = candidate(i, j, pcount, lcount)
            if here is None:
                continue
            remainder, route = solve(i + pcount, j + lcount)
            if here + remainder < best[0]:
                best = here + remainder, [(i, j, pcount, lcount)] + route
        return best
    score, route = solve(0, 0)
    if not math.isfinite(score):
        raise ValueError(f'Could not match {m} lyric lines to {n} audio phrases. Check the lyrics and repetitions.')
    return route


def spectral_onsets(samples):
    """Spectral changes at 10 ms intervals to refine speech-model boundaries."""
    import numpy as np
    win, hop = 640, 160
    padded = np.pad(samples, (win // 2, win // 2))
    frames = np.lib.stride_tricks.sliding_window_view(padded, win)[::hop]
    magnitudes = np.abs(np.fft.rfft(frames * np.hanning(win), axis=-1))
    logmag = np.log1p(magnitudes * 20)
    # Mean absolute change captures consonants and changes of sung notes.
    change = np.mean(np.abs(logmag[4:] - logmag[:-4]), axis=1)
    return np.r_[0, 0, change, 0, 0]


def refine(time, flux):
    import numpy as np
    center = round(time * 100)
    lo, hi = max(0, center - 10), min(len(flux), center + 11)
    if hi <= lo:
        return time
    local = flux[lo:hi]
    if local.max() < 1e-6:
        return time
    positions = np.arange(lo, hi)
    score = local / local.max() - .50 * np.abs(positions - center) / 10
    return float(positions[np.argmax(score)] / 100)


def prepare(audio_path, text_path, models):
    import numpy as np
    title, verses = read_lyrics(text_path)
    samples = decode_audio(audio_path)
    duration = len(samples) / RATE
    phrases = voice_phrases(samples)
    lines = line_words(verses)
    if max(len(phrases), len(lines)) > 3 * min(len(phrases), len(lines)):
        raise ValueError(f'Found {len(phrases)} audio phrases and {len(lines)} lyric lines; check line breaks and repeats.')
    model_frames = []
    for model in models:
        frames = []
        for i, (a, b) in enumerate(phrases):
            left = max(0, a - .17, (phrases[i - 1][1] + a) / 2 if i else 0)
            right = min(duration, b + .17, (b + phrases[i + 1][0]) / 2 if i + 1 < len(phrases) else duration)
            frames.append(model.logits(samples, left, right))
        model_frames.append(frames)
    route = map_phrases(models[0], model_frames[0], lines, phrases)
    flux = spectral_onsets(samples)
    rates = [(phrases[p + pc - 1][1] - phrases[p][0]) /
             syllables([w for line in lines[l:l + lc] for w in line])
             for p, l, pc, lc in route]
    typical = float(np.median(rates))
    cues, warnings, details, repeat_guesses, phrase_warnings = [], [], [], [], []
    for p, l, pcount, lcount in route:
        words = [w for line in lines[l:l + lcount] for w in line]
        elapsed = phrases[p + pcount - 1][1] - phrases[p][0]
        suspicious = pcount > 1 or elapsed / syllables(words) > 1.30 * typical
        words, aligned, repeat = align_with_repeats(
            models, [combine(frames[p:p + pcount]) for frames in model_frames], words, suspicious)
        if repeat:
            repeat_guesses.append({'verse': words[-1]['verse'] + 1, 'line': words[-1]['row'] + 1,
                                   'text': repeat})
        elif suspicious:
            phrase_warnings.append({'verse': words[-1]['verse'] + 1, 'line': words[-1]['row'] + 1,
                                    'start': round(phrases[p][0], 2), 'end': round(phrases[p + pcount - 1][1], 2),
                                    'reason': 'Long or split sung phrase; check for unlisted repetitions.'})
        a, b = (result[1] for result in aligned)
        starts = []
        for i, (word, x, y) in enumerate(zip(words, a, b)):
            disagreement = abs(x['start'] - y['start'])
            # Strong model preference when disagreement is significant; otherwise consensus.
            raw = x['start'] if disagreement > .35 else (x['start'] + y['start']) / 2
            time = refine(raw - .08, flux)
            if i == 0:
                time = phrases[p][0]
            elif pcount > 1:
                for next_start, _ in phrases[p + 1:p + pcount]:
                    if abs(time - next_start) < .25:
                        time = next_start
                        break
            time = max(phrases[p][0], time, starts[-1] + .04 if starts else 0)
            starts.append(time)
            if disagreement > .35 or max(x['confidence'], y['confidence']) < .30:
                warnings.append({'word': word['text'], 'verse': word['verse'] + 1,
                                 'line': word['row'] + 1, 'at': round(time, 2),
                                 'model_difference': round(disagreement, 2),
                                 'confidence': round(max(x['confidence'], y['confidence']), 2)})
            details.append({'text': word['text'], 'start': round(time, 2),
                            'primary': x, 'second': y})
        end_group = phrases[p + pcount - 1][1]
        for i, (word, start) in enumerate(zip(words, starts)):
            end = starts[i+1] if i+1 < len(starts) else end_group
            for a0, b0 in phrases[p:p+pcount]:
                if a0 <= start < b0 < end:
                    end = b0
                    break
            if not start < end <= duration + .02:
                raise ValueError(f'Invalid timing around {word["text"]}')
            cues.append({k: word[k] for k in ('verse','row','word')} |
                        {'start': round(start, 2), 'end': round(min(duration, end), 2)})
    if any(a['end'] > b['start'] for a, b in zip(cues, cues[1:])):
        raise ValueError('Overlapping cues')
    if {(c['verse'], c['row'], c['word']) for c in cues} != {
            (w['verse'], w['row'], w['word']) for line in lines for w in line}:
        raise ValueError('Missing lyric cues')
    song_id = slugify(audio_path.stem)
    song = {'id': song_id, 'title': title, 'duration': round(duration, 2),
            'lyrics': verses, 'cues': cues,
            'verseStart': [next(c['start'] for c in cues if c['verse'] == v) for v in range(len(verses))],
            'audio': f'assets/songs/{song_id}.mp3', 'image': None}
    number = source_song_number(audio_path.name)
    if number is not None:
        song['songNumber'] = number
    image = next((audio_path.with_suffix(ext) for ext in ('.jpg','.jpeg','.png')
                  if audio_path.with_suffix(ext).exists()), None)
    if image:
        song['image'] = f'assets/songs/{song_id}{image.suffix.lower()}'
    return song, {'phrase_count': len(phrases), 'line_count': len(lines),
                  'phrases': [[round(a,2), round(b,2)] for a,b in phrases],
                  'mapping': [list(x) for x in route], 'warnings': warnings,
                  'repeat_guesses': repeat_guesses,
                  'phrase_warnings': phrase_warnings,
                  'word_details': details}, image


def download_models(root):
    from huggingface_hub import hf_hub_download
    for directory, repo, filename, _ in MODEL_SPECS:
        for name in ('vocab.json', filename):
            hf_hub_download(repo, name, local_dir=str(root / directory))


def add_default_artwork(song, existing, assets):
    """Use an original USDA watercolor if the song has no supplied picture."""
    old = existing.get(song['id'])
    if old and old.get('image'):
        song['image'] = old['image']
        if old.get('imageCredit'):
            song['imageCredit'] = old['imageCredit']
        return
    bank = Path(__file__).resolve().parent / 'song-artwork'
    illustrations = json.loads((bank / 'catalog.json').read_text(encoding='utf8'))
    # Prefer unused plates, then the least-used plate if the collection is exhausted.
    def uses(plate):
        path = 'assets/songs/' + plate['file']
        return sum(value.get('image') == path for value in existing.values())
    plate = min(illustrations, key=uses)
    filename = plate['file']
    target = assets / 'songs' / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        shutil.copyfile(bank / filename, target)
    song['image'] = 'assets/songs/' + filename
    song['imageCredit'] = {k: plate[k] for k in ('title', 'artist', 'source', 'scan', 'license')}
    song['imageCredit']['collection'] = 'USDA Pomological Watercolor Collection, National Agricultural Library'
    print(f'Artwork: {plate["title"]}' + (' (reused; add more plates to the bank as needed)' if uses(plate) else ''))


def install_drafts(review_dir, assets):
    """Explicit local acceptance step. A draft is not automatically published."""
    catalog = assets / 'song-catalog.js'
    songs = json.loads(catalog.read_text(encoding='utf8').strip().removeprefix(CATALOG_PREFIX).removesuffix(';'))
    by_id = {song['id']: song for song in songs}
    for path in sorted(review_dir.glob('*.song.json')):
        draft = json.loads(path.read_text(encoding='utf8'))
        if not draft.get('approved'):
            print(f'Skipping unapproved draft: {path.name}')
            continue
        song = draft['song']
        # Reprocessing an installed tune via a normalized temporary filename
        # must not discard its original MP3 number.
        previous = by_id.get(song['id'], {})
        if not valid_song_number(song.get('songNumber')):
            song.pop('songNumber', None)
            if valid_song_number(previous.get('songNumber')):
                song['songNumber'] = previous['songNumber']
        for field in ('audio', 'image'):
            if song.get(field):
                rel = Path(song[field])
                source = review_dir / rel.name
                destination = assets / 'songs' / rel.name
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, destination)
        if not song.get('image'):
            add_default_artwork(song, by_id, assets)
        by_id[song['id']] = song
        print('Accepted:', song['title'])
    catalog.write_text(CATALOG_PREFIX + json.dumps(list(by_id.values()), ensure_ascii=False, indent=2) + ';\n',
                       encoding='utf8')


def apply_staged_song_number(song, staged):
    # Staged MP3s are renamed after the title; only the original filename
    # recorded in the private staging manifest is authoritative.
    if song['id'] in staged:
        song.pop('songNumber', None)
        number = staged[song['id']].get('songNumber')
        if valid_song_number(number):
            song['songNumber'] = number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, help='Folder with matching MP3 and UTF-8 TXT files')
    parser.add_argument('--review', type=Path, required=True, help='Folder for drafts and review reports')
    parser.add_argument('--models', type=Path, default=Path('tmp/song-models'))
    parser.add_argument('--deps', type=Path, help='Optional local Python packages directory')
    parser.add_argument('--download-models', action='store_true', help='Download public models only, never song audio')
    parser.add_argument('--install-approved', action='store_true', help='Install only marked-approved drafts locally')
    parser.add_argument('--assets', type=Path, default=Path('outputs/assets'))
    args = parser.parse_args()
    if args.deps:
        sys.path.insert(0, str(args.deps.resolve()))
    if args.install_approved:
        install_drafts(args.review, args.assets)
        return
    if not args.input:
        parser.error('--input is required to prepare new songs')
    if args.download_models:
        download_models(args.models)
    models = [SpeechModel(args.models, spec) for spec in MODEL_SPECS]
    args.review.mkdir(parents=True, exist_ok=True)
    staged_manifest = args.input / 'queue-staged.json'
    staged = {row['songId']: row for row in json.loads(staged_manifest.read_text(encoding='utf8'))} if staged_manifest.exists() else {}
    failed = False
    for mp3 in sorted(args.input.glob('*.mp3')):
        try:
            song, report, image = prepare(mp3, mp3.with_suffix('.txt'), models)
            id_ = song['id']
            apply_staged_song_number(song, staged)
            shutil.copyfile(mp3, args.review / f'{id_}.mp3')
            if image:
                shutil.copyfile(image, args.review / Path(song['image']).name)
            draft = {'approved': False, 'song': song, 'review': report}
            (args.review / f'{id_}.song.json').write_text(json.dumps(draft, ensure_ascii=False, indent=2), encoding='utf8')
            flags = sum(len(report[key]) for key in ('warnings','repeat_guesses','phrase_warnings'))
            print(f'{song["title"]}: {len(song["cues"])} cues, {flags} review flags; draft saved', flush=True)
        except (ValueError, FileNotFoundError) as error:
            print(f'CHECK {mp3.name}: {error}', file=sys.stderr, flush=True)
            failed = True
    if failed:
        sys.exit(1)


if __name__ == '__main__':
    main()
