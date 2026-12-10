"""Build both illustrated Fibel books in the site's MW/BW Hand Schrift.

The books use the existing colored illustrations, reviewed reading syllables
and the site's actual BW cursive encoder. --sample retains the two-page preview.
"""
import argparse
import importlib.util
import json
import math
import re
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

from pypdf import PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


spec = importlib.util.spec_from_file_location(
    "fibel", Path(__file__).with_name("build-fibel-illustrated.py")
)
fibel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fibel)
fibel.FONT = "FibelBWHandSchrift"
pdfmetrics.registerFont(TTFont(fibel.FONT, str(fibel.ASSETS / "MexMW-BWHandSchrift-LightDB.ttf")))
fibel.measure.cache_clear()

ENTRIES = fibel.ENTRIES
OUTPUT = fibel.ROOT / "output" / "pdf"
OUTPUT.mkdir(parents=True, exist_ok=True)

# Convert complete words for ordinary reading, and complete syllables for
# the learning version (the visible hyphen deliberately breaks the pen join).
tokens = set()
for _, slug, title, passage in ENTRIES:
    tokens.update((title + " " + passage).split())
    for _, caption in fibel.PICTURES[slug]:
        tokens.update(caption.split())
tokens |= {fibel.mark_syllables(token) for token in tokens}
tokens.update(word for line in (*fibel.COVER_TEXT, "Handschrift", "Handschrift mit Silben") for word in line.split())
code = """
const fs=require('fs');
const encode=new Function(fs.readFileSync(process.argv[1],'utf8')+'\\nreturn convert;')();
const tokens=JSON.parse(fs.readFileSync(0,'utf8'));
// This legacy cursive font has an em-dash glyph but no en-dash glyph.
const result=Object.fromEntries(tokens.map(t=>[t,encode(t.replaceAll('\u00ad','-').replace(/^–$/,'—'))]));
process.stdout.write(JSON.stringify(result));
"""
fibel.ENCODING = json.loads(subprocess.run(
    ["node", "-e", code, str(fibel.ASSETS / "font-conversion.js")],
    input=json.dumps(sorted(tokens), ensure_ascii=False).encode("utf8"),
    capture_output=True, check=True,
).stdout.decode("utf8"))


def readable_paragraph(text, size, syllables, max_rows):
    """Use remaining rows for natural phrase/sentence breaks, without splitting words."""
    words = text.split()
    width = fibel.RIGHT - fibel.LEFT
    limit = width * width
    weak = {"und", "oder", "der", "die", "das", "den", "dem", "des",
            "ein", "eine", "einen", "einem", "mit", "auf", "am", "im",
            "an", "zu", "zum", "zur", "von", "in", "bei", "vor"}
    n = len(words)
    choices = [[] for _ in words]
    for start in range(n):
        for end in range(start + 1, n + 1):
            row = " ".join(words[start:end])
            used = fibel.measure(row, size, syllables)
            if used > width:
                break
            cost = 0.2 * (width - used) ** 2
            # Strongly prefer a sentence ending at a line end. Avoid leaving
            # one article / conjunction stranded at the end of a line.
            cost += sum(w.endswith((".", "!", "?")) for w in words[start:end-1]) * limit
            if end < n:
                if words[end-1].lower() in weak:
                    cost += limit * 0.45
                if words[end-1].endswith((";", ":", ",")):
                    cost -= limit * 0.12
            if end - start == 1 and n > 1:
                cost += limit * 0.8
            choices[start].append((end, row, cost))

    @lru_cache(maxsize=None)
    def solve(start, remaining):
        if start == n:
            return (0.0, [])
        if remaining == 0:
            return (math.inf, [])
        best = (math.inf, [])
        for end, row, cost in choices[start]:
            downstream, rest = solve(end, remaining - 1)
            if cost + downstream < best[0]:
                best = (cost + downstream, [row] + rest)
        return best

    total, rows = solve(0, max_rows)
    return rows if math.isfinite(total) else None


def fit_at_size(slug, text, syllables, size):
    groups = fibel.POEM if slug == "das-bueblein-auf-dem-baum" else re.split(r"(?<=[.!?])\s+", text)
    captioned = any(caption for _, caption in fibel.PICTURES[slug])
    gap = 70 if captioned else 45
    lead = size * 1.45
    max_top = fibel.IMAGE_TOP - gap - 90
    max_rows = 1 + math.floor((max_top - 68) / lead)
    rows = [row for sentence in groups for row in fibel.wrap(sentence, size, syllables)]
    if len(rows) > max_rows:
        if slug == "das-bueblein-auf-dem-baum":
            return None
        rows = readable_paragraph(text, size, syllables, max_rows)
        if rows is None:
            return None
    top = max(470, 68 + (len(rows) - 1) * lead)
    assert top <= max_top
    return rows, size, lead, top, top + gap


def paired_layouts(slug, source):
    """Keep the font size identical in both editions of the same passage."""
    for size in range(32, 27, -1):
        plain = fit_at_size(slug, source, False, size)
        marked = fit_at_size(slug, source, True, size)
        if plain is not None and marked is not None:
            return {False: plain, True: marked}
    raise ValueError(f"Cannot fit {slug} in one readable page")


def draw_reading(doc, entry, page_number, layout, syllables):
    source_page, slug, title, source = entry
    rows, size, lead, top, image_bottom = layout
    assert " ".join(rows) == source
    doc.setFillColor(HexColor("#171717"))
    title_size = min(43, 43 * (fibel.RIGHT - fibel.LEFT) / fibel.measure(title, 43, syllables))
    fibel.draw_text(doc, fibel.LEFT, 730, title, title_size, syllables=syllables)
    images = fibel.PICTURES[slug]
    slot = (fibel.RIGHT - fibel.LEFT - 18 * (len(images) - 1)) / len(images)
    for i, (key, caption) in enumerate(images):
        center = fibel.LEFT + i * (slot + 18) + slot / 2
        width = min(slot - 8, 340)
        fibel.place_cover_picture(doc, key, center - width / 2, image_bottom,
                                  width, fibel.IMAGE_TOP - image_bottom, True)
        if caption:
            caption_size = min(23, 23 * (slot - 10) / fibel.measure(caption, 23, syllables))
            fibel.draw_text(doc, center, top + 44, caption, caption_size,
                            center=True, syllables=syllables)
    for row_index, row in enumerate(rows):
        fibel.draw_text(doc, fibel.LEFT, top - lead * row_index, row, size, syllables=syllables)
    doc.setFont(fibel.FONT, 16)
    doc.drawCentredString(fibel.W / 2, 30, str(page_number))
    print(slug, "syllables" if syllables else "ordinary", size, "pt", len(rows), "lines")


def new_pdf(path, syllables):
    doc = canvas.Canvas(str(path), pagesize=fibel.letter, invariant=1, pageCompression=1)
    doc.setTitle("Kurze Lesestücke - MW Hand Schrift" + (" - mit Silben" if syllables else ""))
    doc.setAuthor("German Worksheets")
    doc.setSubject("Deutsche Fibel (1901); historical source illustrations with AI-assisted colorization")
    return doc


def build(syllables, layouts, sample=False):
    suffix = "-with-syllables" if syllables else ""
    if sample:
        path = OUTPUT / f"fibel-bw-hand-schrift-sample{suffix}.pdf"
        doc = new_pdf(path, syllables)
        for index, entry in enumerate(ENTRIES[:2], 1):
            draw_reading(doc, entry, index, layouts[entry[1]][syllables], syllables)
            doc.showPage()
        doc.save()
        return path
    dest = fibel.ASSETS / "fibel" / ("illustrated-bw-syllables" if syllables else "illustrated-bw")
    dest.mkdir(parents=True, exist_ok=True)
    writer = PdfWriter()
    writer.add_metadata({
        "/Title": "Kurze Lesestücke - MW Hand Schrift" + (" - mit Silben" if syllables else ""),
        "/Author": "German Worksheets",
        "/Subject": "Historical source illustrations with AI-assisted colorization; see image sources.",
    })
    writer.append(str(fibel.build_cover(dest, color=True, syllables=syllables,
                                       edition_label="Handschrift mit Silben" if syllables else "Handschrift",
                                       handwritten=True)), import_outline=False)
    writer.add_outline_item("Deckblatt", 0)
    for index, entry in enumerate(ENTRIES, 1):
        path = dest / f"{entry[1]}.pdf"
        doc = new_pdf(path, syllables)
        draw_reading(doc, entry, index, layouts[entry[1]][syllables], syllables)
        doc.save()
        writer.append(str(path), import_outline=False)
        writer.add_outline_item(entry[2], index)
    writer.set_page_label(0, 0, prefix="Deckblatt")
    writer.set_page_label(1, len(ENTRIES), style="/D", start=1)
    path = dest / "alle-lesestuecke.pdf"
    writer.write(path)
    writer.close()
    shutil.copyfile(fibel.COLOR_DEST / "image-sources.txt", dest / "image-sources.txt")
    shutil.copyfile(path, OUTPUT / f"fibel-bw-hand-schrift{suffix}.pdf")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sample", action="store_true")
    args = parser.parse_args()
    layouts = {entry[1]: paired_layouts(entry[1], entry[3]) for entry in (ENTRIES[:2] if args.sample else ENTRIES)}
    build(False, layouts, sample=args.sample)
    build(True, layouts, sample=args.sample)
