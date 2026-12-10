"""Stage ready entries exported from the private admin song list for offline alignment."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
from song_numbers import source_song_number


def slug(title):
    return re.sub(r'[^a-z0-9]+', '-', title.lower().translate(str.maketrans(
        {'ä':'ae','ö':'oe','ü':'ue','ß':'ss'}))).strip('-') or 'song'


def fingerprint(path):
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
    return digest.digest()


def stage(manifest, destination, override=None, only=None, assets=Path('outputs/assets')):
    data = json.loads(manifest.read_text(encoding='utf-8-sig'))
    if data.get('schema') != 1 or not isinstance(data.get('songs'), list):
        raise ValueError('Use a ready-songs JSON export from Admin.')
    existing = {}
    prefix = 'window.GermanWorksheetSongs = '
    catalog = assets / 'song-catalog.js'
    if catalog.exists():
        entries = json.loads(catalog.read_text(encoding='utf8').strip().removeprefix(prefix).removesuffix(';'))
        existing = {s['id']: assets / 'songs' / Path(s['audio']).name for s in entries}
    destination.mkdir(parents=True, exist_ok=True)
    staged = []
    for row in data['songs']:
        if row.get('state') != 'ready' or (only and row.get('id') not in only):
            continue
        title, lyrics = row.get('title', '').strip(), row.get('lyrics', '').strip()
        if not title or not lyrics:
            raise ValueError('Ready songs must have a title and lyrics.')
        path = PurePosixPath(row['filePath'])
        if path.is_absolute() or len(path.parts)<2 or any(p in ('.','..') or '\\' in p or ':' in p for p in path.parts) or path.suffix.lower()!='.mp3':
            raise ValueError(f'Unsafe recording path: {path}')
        root = override or row.get('sourceFolder')
        if not root:
            raise ValueError(f'Specify --root for {path.parts[0]}, or save the folder location in Admin.')
        root = Path(root).expanduser().resolve(strict=True)
        source = root.joinpath(*path.parts[1:]).resolve(strict=True)
        if not source.is_relative_to(root) or not source.is_file() or source.stat().st_size != row['size']:
            raise ValueError(f'The selected recording changed or is outside the folder: {path}')
        stem = slug(title)
        # Disambiguate different recordings with the same title; exact existing
        # MP3s may intentionally be reprocessed with corrected lyrics.
        if (stem in existing and existing[stem].is_file() and fingerprint(existing[stem]) != fingerprint(source)) or any(x['songId']==stem for x in staged):
            stem += '-recording-'+str(row['id'])
        mp3, txt = destination / (stem+'.mp3'), destination / (stem+'.txt')
        shutil.copyfile(source, mp3)
        txt.write_text('Title: '+title+'\n\n'+lyrics+'\n',encoding='utf8')
        record = {'queueId':row['id'],'revision':row['revision'],'songId':stem,'title':title}
        number = source_song_number(path.name)
        if number is not None:
            record['songNumber'] = number
        staged.append(record)
    (destination/'queue-staged.json').write_text(json.dumps(staged,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    return staged


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest',type=Path)
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--root',type=Path,help='Override with the selected MP3 folder on this computer')
    parser.add_argument('--only',type=int,nargs='+',help='Optional list of specific queue IDs')
    args=parser.parse_args()
    prepared=stage(args.manifest,args.output,args.root,args.only)
    print(f'Staged {len(prepared)} ready recordings. Run import-songs.py on this folder only when requested.')
