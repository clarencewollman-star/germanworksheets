"""Verify local fallback artwork selection without invoking speech models."""
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory

spec = importlib.util.spec_from_file_location('song_importer', Path(__file__).with_name('import-songs.py'))
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)

bank = Path(__file__).with_name('song-artwork')
plates = json.loads((bank / 'catalog.json').read_text(encoding='utf8'))

with TemporaryDirectory() as tmp:
    assets = Path(tmp)
    songs = {}
    for i, plate in enumerate(plates):
        song = {'id': f'song-{i}', 'image': None}
        importer.add_default_artwork(song, songs, assets)
        assert song['image'] == 'assets/songs/' + plate['file']
        assert song['imageCredit']['source'] == plate['source']
        assert (assets / 'songs' / plate['file']).read_bytes() == (bank / plate['file']).read_bytes()
        songs[song['id']] = song
    recreated = {'id': 'song-0', 'image': None}
    importer.add_default_artwork(recreated, songs, assets)
    assert recreated == songs['song-0']
    songs['original'] = {'id': 'original', 'image': 'assets/songs/provided.jpg'}
    recreated = {'id': 'original', 'image': None}
    importer.add_default_artwork(recreated, songs, assets)
    assert recreated == songs['original']
    extra = {'id': 'extra', 'image': None}
    importer.add_default_artwork(extra, songs, assets)
    assert extra['image'] == songs['song-0']['image']

print(f'PASS: {len(plates)} unique USDA plates, source credits, existing pictures preserved, reuse only after exhaustion.')
