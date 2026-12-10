# Song Projector batch import (local only)

The website plays static MP3s and uses fixed word cues. The speech alignment
models are **not** installed on the website or in its Docker image. Teachers
do not need to adjust any timings while using the projector.

## Prepare a folder

Alternatively, open **Admin → Song preparation**, select a folder of MP3s and
save the lyrics. The private list stores filenames, optional local folder
locations, text and progress in the existing persistent admin database;
recordings are not uploaded. Use **Save & mark ready** on complete lyrics.
Nothing runs automatically. When the owner asks for processing, export the
ready list from Admin and stage the selected recordings locally:

```powershell
python scripts/stage-song-queue.py "song-queue-ready.json" --output tmp/queue-input --root "C:/path/German Songs"
python scripts/import-songs.py --input tmp/queue-input --review tmp/queue-review
```

The root override is optional when the user supplied a local folder location.
Use a fresh stage folder for each batch. The export retains queue IDs and a
revision so the agent can mark the correct songs processed after review. The
admin list also recognizes a published song with matching title, exact MP3
size, and lyrics. Never check in or publish the private queue export.

Use matching filenames for recordings and plain UTF-8 text:

```text
German Songs/
  wenn-mein-stuendlein.mp3
  wenn-mein-stuendlein.txt
  wenn-mein-stuendlein.jpg  (optional)
```

In each text file, put the lyrics **in the order actually sung**. Use one
lyric line per line in the file and a blank line between verses. A title is
optional; use the prefix `Title:` if supplying one. Numbered verses also work.
Include any repeated verses or refrains, even if the printed original does not
repeat them. Preserve spelling and punctuation in normal German Unicode; the
projector handles the site's Fraktur and cursive encodings.

If the original recording starts with a collection number (for example,
`207 Wenn endlich eh es Zion meint 2.mp3`), the importer saves that leading
number as `songNumber`. The projector displays it before the title and
sorts songs numerically. A trailing take or copy number is not a song
number. The admin queue's staging step preserves the original number even
when renaming the recording to its title. To recover numbers for existing
installed recordings, compare the actual MP3 bytes against the collection:

```powershell
python scripts/backfill-song-numbers.py "C:/path/to/original/MP3s"
```

The backfill changes metadata only for exact recording matches with an
unambiguous leading number. It never renames or replaces audio.

If no picture is supplied, the installer selects an unused illustration from
the public-domain [USDA Pomological Watercolor Collection](https://search.nal.usda.gov/discovery/collectionDiscovery?vid=01NAL_INST:MAIN&collectionId=81279629860007426).
The local `scripts/song-artwork/` bank contains original USDA scans resized
for the projector, together with the artist, official archive handle, and
download source. Only assigned images are copied to the website. Existing
song pictures are kept when a recording is reimported without a new picture.
Add more plates to the bank as the song library grows.

## Prepare drafts

Run from the project root with Python 3.10+:

```powershell
python -m pip install numpy av onnxruntime huggingface_hub
python scripts/import-songs.py --input "C:/path/German Songs" --review tmp/song-review --download-models
```

The initial download caches about 480 MB of public German speech models under
`tmp/song-models/`. On later imports omit `--download-models`. For a different
local cache use `--models PATH` and optionally `--deps PATH` for separately
installed Python libraries. The two models run locally on the CPU and receive
no song audio over the network. The installer does not upload anything.

The importer locates breaths and sung phrases, uses two independent speech
models to align the supplied words, refines timings against the audio's note
changes, and writes a `.song.json` review draft for each recording. The review
includes disagreement and low-confidence flags, phrase mappings, and possible
repetitions. Keep those files in the review folder, not the website. Singing
and unexpected repetitions can confuse the models; review flags against the
recording and rerun with corrected lyrics if necessary. The importer proposes
repeats only if both models provide evidence, and never automatically
approves a draft.

## Approve and install locally

After checking the results, mark a reviewed draft's `approved` field true.
For any remaining audio-specific correction, edit the fixed cue boundaries in
that draft; editing the web player's timing is not necessary. Preserve the
original lyric words and ensure the ends of cues do not overlap the starts of
following cues. Then:

```powershell
python scripts/import-songs.py --review tmp/song-review --install-approved
node scripts/stamp-version.cjs
```

Approved songs and their MP3s are installed in `outputs/assets/`. The
Song Projector on `outputs/test.html` reads the catalog and lets teachers pick
any available song. Use the site's regular local test and release workflow
before pushing to GitHub. Only upload with the owner's explicit authorization.
