"""Build the illustrated, one-page readers from the original Fibel transcriptions.

Images are local scans of the supplied 1901 book or individually credited
public-domain/CC0 images. The optional color edition uses AI-assisted
colorizations of those source illustrations. No network requests.
"""
import argparse
import json
import re
import subprocess
from pathlib import Path
from functools import lru_cache

from PIL import Image
from pypdf import PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "outputs" / "assets"
ART = ASSETS / "fibel" / "reading-images"
DEST = ASSETS / "fibel" / "illustrated"
COLOR_ART = ASSETS / "fibel" / "reading-images-color"
COLOR_DEST = ASSETS / "fibel" / "illustrated-color"
SYLLABLE_DEST = ASSETS / "fibel" / "illustrated-syllables"
ALREADY_COLOR = {"apple-watercolor", "sheep", "white-horse"}
ENTRIES = json.loads(Path(__file__).with_name("fibel-beginner.json").read_text(encoding="utf8"))
# Reviewed spoken-syllable divisions of the fixed reading vocabulary.
# Unlike typesetting line-break algorithms, they include single vowels:
# O-fen, A-bend, I-da, and so on.
SYLLABLES = json.loads(Path(__file__).with_name("fibel-syllables.json").read_text(encoding="utf8"))
CREDITS = {
    v["id"]: v for v in json.loads(Path(__file__).with_name("fibel-illustrated-images.json").read_text(encoding="utf8"))
}

# Picture cues are selected for the content, not just the opening letter.
# A caption is used for a meaningful comparison of two objects or actions.
PICTURES = {
    "das-dach": [("fibel-16-dach", "")],
    "der-ofen": [("fibel-15-oefen", "die Öfen"), ("fibel-07-ofen", "der Ofen")],
    "der-apfel": [("fibel-07-apfel", "der Apfel am Ast"), ("apple-watercolor", "der Apfel")],
    "das-auge": [("fibel-12-auge", "")],
    "die-geige": [("fibel-19-geige", "")],
    "das-schaf": [("sheep", "")],
    "der-stuhl": [("wood-chair", "der Stuhl"), ("armchair", "der Sessel")],
    "das-nest": [("fibel-04-nest", "")],
    "die-maus": [("fibel-06-maus", "die Maus"), ("fibel-22-maeuse", "die Mäuse")],
    "die-rosen": [("fibel-08-rose", "")],
    "die-voegel": [("fibel-09-voegel", "die Vögel"), ("fibel-04-nest", "das Nest")],
    "der-wagen": [("fibel-09-wagen", "der Wagen"), ("white-horse", "das Roß")],
    "die-ziege": [("fibel-18-ziege", "")],
    "die-puppe": [("fibel-18-puppe", "")],
    "die-uhr": [("fibel-10-uhr", "")],
    "der-tisch": [("fibel-11-tisch", "")],
    "ida": [("fibel-41-schulweg", "auf dem Schulweg"), ("fibel-20-buch", "das Buch")],
    "der-jaeger": [("fibel-19-jaeger", "")],
    "die-fische": [("fibel-12-fisch", "der Fisch"), ("fibel-46-fischlein", "der Fischer")],
    "die-kirche": [("fibel-17-kirche", "")],
    "die-lampe": [("fibel-06-lampe", "")],
    "der-baum": [("fibel-11-baum", "der Baum"), ("fibel-07-apfel", "der Ast")],
    "der-hahn": [("fibel-14-hahn", "der Hahn"), ("fibel-43-kuechlein", "die Hühner")],
    "das-ei": [("fibel-05-ei", "das Ei"), ("fibel-43-kuechlein", "die Hühner")],
    "das-bueblein-auf-dem-baum": [("boy-in-tree", "")],
    "das-pferd": [("white-horse", "das Pferd"), ("fibel-09-wagen", "der Wagen")],
}

POEM = [
    "Steigt das Büblein auf den Baum,",
    "o so hoch, man sieht es kaum,",
    "steigt von Ast zu Ästchen,",
    "schaut das Vogelnestchen.",
    "Ei, da lacht es!",
    "Hei, da kracht es!",
    "Plumps, da liegt es – drunten!",
]

COVER_TEXT = (
    "Kurze", "Lesestücke", "Deutsche Fibel von 1901",
    "Farbausgabe", "Mit Silben", "Originalbilder", "Name:",
)

FONT = "FibelFraktur"
LEFT, RIGHT = 54, 558
W, H = letter
TEXT_TOP, TEXT_BOTTOM = 476, 60
IMAGE_TOP = 697


def mark_syllables(text):
    def mark(match):
        word = match.group()
        split = SYLLABLES[word.lower()].split("-")
        assert "".join(split) == word.lower()
        offset = 0
        parts = []
        for part in split:
            parts.append(word[offset:offset + len(part)])
            offset += len(part)
        return "\u00ad".join(parts)
    return re.sub(r"[A-Za-zÄÖÜäöüß]+", mark, text)


def load_encoding():
    """Use the same Fraktur encoder as the website on complete words."""
    tokens = set()
    for _, slug, title, passage in ENTRIES:
        tokens.update((title + " " + passage).split())
        for _, caption in PICTURES[slug]:
            tokens.update(caption.split())
    code = """
      const fs=require('fs');
      const encode=new Function(fs.readFileSync(process.argv[1],'utf8')+'\\nreturn convertFraktur;')();
      const tokens=JSON.parse(fs.readFileSync(0,'utf8'));
      // Use round s at genuine compound/suffix boundaries, not ordinary
      // reading-syllable breaks (Was-ser, Mes-ser retain long s).
      const prepare=t=>t.replace(/(Got\u00ad?tes|Mäus|Näs|Haus)(?=\u00ad?(?:haus|wort|chen|tier))/gi,m=>m.replace(/s$/,'–')).replace(/^–$/,'—');
      const result=Object.fromEntries(tokens.map(t=>[t,encode(prepare(t)).replaceAll('\u00ad','-')]));
      process.stdout.write(JSON.stringify(result));
    """
    cover_tokens = {token for text in COVER_TEXT for token in text.split()}
    return json.loads(subprocess.run(
        ["node", "-e", code, str(ASSETS / "font-conversion.js")],
        input=json.dumps(sorted(tokens | {mark_syllables(t) for t in tokens} | cover_tokens), ensure_ascii=False).encode("utf8"),
        capture_output=True, check=True
    ).stdout.decode("utf8"))


ENCODING = load_encoding()


def fraktur(text, syllables=False):
    return " ".join(ENCODING[mark_syllables(word) if syllables else word] for word in text.split())


@lru_cache(maxsize=12000)
def measure(text, size, syllables=False):
    return pdfmetrics.stringWidth(fraktur(text, syllables), FONT, size)


def draw_text(doc, x, y, text, size, center=False, syllables=False):
    if center:
        x -= measure(text, size, syllables) / 2
    doc.setFont(FONT, size)
    # Retain Unicode spelling for copying, despite the legacy glyph mapping.
    display = mark_syllables(text).replace("\u00ad", "-") if syllables else text
    actual = "FEFF" + display.encode("utf-16-be").hex().upper()
    doc.addLiteral(f"/Span << /ActualText <{actual}> >> BDC")
    doc.drawString(x, y, fraktur(text, syllables))
    doc.addLiteral("EMC")


def wrap(text, size, syllables=False):
    """Prefer the fewest lines with gentle, balanced lengths; never split a word."""
    words = text.split()
    width = RIGHT - LEFT
    n = len(words)
    weak_endings = {"und", "oder", "der", "die", "das", "den", "dem", "des",
                   "ein", "eine", "einen", "einem", "einer", "mit", "auf", "am",
                   "im", "an", "zu", "zum", "zur", "von", "in", "bei", "vor"}
    best = {n: ((0, 0), [])}
    for i in range(n - 1, -1, -1):
        options = []
        for j in range(i + 1, n + 1):
            row = " ".join(words[i:j])
            used = measure(row, size, syllables)
            if used > width:
                break
            (count, cost), remaining = best[j]
            # Avoid a stranded word on a line when the surrounding sentence
            # could instead be split into balanced readable phrases.
            penalty = width * width if j - i == 1 and n > 1 else 0
            if j < n:
                ending = words[j-1].lower()
                if ending in weak_endings:
                    penalty += width * width * 0.30
                if ending.endswith((".", "!", "?")):
                    penalty -= width * width * 0.18
                elif ending.endswith((";", ":", ",")):
                    penalty -= width * width * 0.10
            options.append(((count + 1, cost + (width - used) ** 2 + penalty),
                            [row] + remaining))
        if not options:
            raise ValueError(f"Word does not fit: {words[i]}")
        best[i] = min(options, key=lambda option: option[0])
    return best[0][1]


def fit_reading(slug, text, syllables=False):
    # Keep sentences on separate lines whenever practical. Make room for
    # longer passages by adapting the illustration height, not squeezing
    # out the generous reading line spacing.
    sentences = re.split(r"(?<=[.!?])\s+", text)
    groups = POEM if slug == "das-bueblein-auf-dem-baum" else sentences
    captioned = any(caption for _, caption in PICTURES[slug])
    gap = 60 if captioned else 36
    max_top = IMAGE_TOP - gap - 112
    modes = [groups] if slug == "das-bueblein-auf-dem-baum" else [groups, [text]]
    for group in modes:
        for size in range(32, 29, -1):
            leading = 1.43 * size
            rows = [row for sentence in group for row in wrap(sentence, size, syllables)]
            top = max(TEXT_TOP, TEXT_BOTTOM + (len(rows) - 1) * leading)
            if top <= max_top:
                return rows, size, leading, top, top + gap
    raise ValueError(f"Passage does not fit: {slug}")


def pictures(doc, items, image_bottom, text_top, color=False, syllables=False):
    count = len(items)
    slot_width = (RIGHT - LEFT - 18 * (count - 1)) / count
    for i, (key, caption) in enumerate(items):
        center = LEFT + i * (slot_width + 18) + slot_width / 2
        path = (COLOR_ART if color and key not in ALREADY_COLOR else ART) / f"{key}.jpg"
        with Image.open(path) as im:
            # Maintain source image proportions on the page.
            scale = min((min(slot_width, 345) - 8) / im.width,
                        (IMAGE_TOP - image_bottom) / im.height)
            w, h = im.width * scale, im.height * scale
            x, y = center - w / 2, image_bottom + (IMAGE_TOP - image_bottom - h) / 2
            doc.drawImage(str(path), x, y, w, h)
        if caption:
            doc.setFillColor(HexColor("#202020"))
            caption_size = min(20, 20 * (slot_width - 12) / measure(caption, 20, syllables))
            draw_text(doc, center, text_top + 36, caption, caption_size, center=True, syllables=syllables)


def place_cover_picture(doc, key, x, y, width, height, color):
    path = (COLOR_ART if color and key not in ALREADY_COLOR else ART) / f"{key}.jpg"
    with Image.open(path) as im:
        scale = min(width / im.width, height / im.height)
        w, h = im.width * scale, im.height * scale
        doc.drawImage(str(path), x + (width - w)/2, y + (height - h)/2, w, h)


def build_cover(dest, color=False, syllables=False, edition_label=None, handwritten=False):
    """A separate unnumbered title page; the pictures all come from the book."""
    path = dest / "cover.pdf"
    doc = canvas.Canvas(str(path), pagesize=letter, invariant=1, pageCompression=1)
    doc.setTitle("Kurze Lesestücke - Deckblatt")
    doc.setAuthor("German Worksheets")
    doc.setSubject("Deutsche Fibel (1901)")
    navy = HexColor("#24456A")
    gold = HexColor("#C29A48")
    accent = HexColor("#3B755B" if syllables else "#B43A32" if color else "#24456A")

    # A light, ink-friendly frame with space for a three-hole punch.
    doc.setStrokeColor(navy)
    doc.setLineWidth(2.5)
    doc.rect(54, 46, W - 108, H - 92, stroke=1, fill=0)
    doc.setStrokeColor(gold)
    doc.setLineWidth(0.85)
    doc.rect(60, 52, W - 120, H - 104, stroke=1, fill=0)

    doc.setFillColor(accent)
    draw_text(doc, W / 2, 683 if handwritten else 675, "Kurze", 54 if handwritten else 60, center=True)
    doc.setFillColor(navy)
    draw_text(doc, W / 2, 607 if handwritten else 610, "Lesestücke",
              min(58 if handwritten else 70, 440 / measure("Lesestücke", 1)), center=True)
    draw_text(doc, W / 2, 558 if handwritten else 568, "Deutsche Fibel von 1901", 25, center=True)
    doc.setStrokeColor(gold)
    doc.setLineWidth(1.7)
    doc.line(164, 539 if handwritten else 550, 448, 539 if handwritten else 550)

    place_cover_picture(doc, "fibel-41-schulweg", 168, 309, 276, 220 if handwritten else 230, color)
    # Keep the untouched-art edition's cover free of generative editing.
    # Its archival watercolor, photograph, and painting already have color.
    thumbnails = ("fibel-07-apfel", "fibel-14-hahn", "fibel-08-rose") if color else (
        "apple-watercolor", "sheep", "white-horse"
    )
    for i, key in enumerate(thumbnails):
        place_cover_picture(doc, key, 79 + i * 155, 170, 144, 129, color)

    label = edition_label or ("Mit Silben" if syllables else "Farbausgabe" if color else "Originalbilder")
    doc.setFillColor(accent)
    doc.roundRect(174, 111, 264, 40, 7, stroke=0, fill=1)
    doc.setFillColor(HexColor("#FFFFFF"))
    draw_text(doc, W / 2, 125 if handwritten else 122, label, min(24, 236 / measure(label, 1)), center=True)

    doc.setFillColor(navy)
    draw_text(doc, 123, 78, "Name:", 20)
    doc.setStrokeColor(navy)
    doc.setLineWidth(0.8)
    doc.line(195 if handwritten else 185, 77, 488, 77)
    doc.save()
    return path


def build(source_page, slug, title, text, color=False, syllables=False, page_number=1):
    path = (SYLLABLE_DEST if syllables else COLOR_DEST if color else DEST) / f"{slug}.pdf"
    doc = canvas.Canvas(str(path), pagesize=letter, invariant=1, pageCompression=1)
    doc.setTitle(f"{title} - Illustriertes Lesestück" + (" mit Silbentrennung" if syllables else ""))
    doc.setAuthor("German Worksheets")
    # Keep credits in metadata and the separate sources file, not on children's pages.
    credits = [f"{CREDITS[key]['author']}: {CREDITS[key]['title']}; {CREDITS[key]['license']}; {CREDITS[key]['source']}" for key, _ in PICTURES[slug] if key in CREDITS]
    doc.setSubject(f"Deutsche Fibel (1901), S. {source_page}; historische Illustrationen und gemeinfreie Fotos" + ("; KI-unterstützte Kolorierung" if color else "") + ("; Silbentrennung" if syllables else ""))
    doc.setKeywords("; ".join(["Deutsche Fibel (1901)", *credits]))
    doc.setFillColor(HexColor("#171717"))
    title_size = min(36, 36 * (RIGHT - LEFT) / measure(title, 36, syllables))
    draw_text(doc, LEFT, 733, title, title_size, syllables=syllables)
    rows, size, leading, text_top, image_bottom = fit_reading(slug, text, syllables)
    pictures(doc, PICTURES[slug], image_bottom, text_top, color=color, syllables=syllables)
    assert " ".join(rows) == text, slug
    doc.setFillColor(HexColor("#202020"))
    for i, row in enumerate(rows):
        draw_text(doc, LEFT, text_top - i * leading, row, size, syllables=syllables)
    # The number is the only footer content; it matches the collected book.
    doc.setFont(FONT, 16)
    doc.drawCentredString(W / 2, 30, str(page_number))
    doc.save()
    print(slug, size, len(rows), f"picture height {IMAGE_TOP-image_bottom:.0f} pt")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--color", action="store_true", help="Build the full-color reading edition.")
    parser.add_argument("--syllables", action="store_true", help="Build the full-color edition with reading syllables.")
    args = parser.parse_args()
    color = args.color or args.syllables
    assert set(PICTURES) == {entry[1] for entry in ENTRIES}
    used = {key for items in PICTURES.values() for key, _ in items}
    assert used == {path.stem for path in ART.glob("*.jpg")}
    assert used - {key for key in used if key.startswith("fibel-")} == set(CREDITS)
    if color:
        assert used - ALREADY_COLOR == {path.stem for path in COLOR_ART.glob("*.jpg")}
    pdfmetrics.registerFont(TTFont(FONT, str(ASSETS / "tfrakmed.ttf")))
    dest = SYLLABLE_DEST if args.syllables else COLOR_DEST if color else DEST
    dest.mkdir(exist_ok=True, parents=True)
    writer = PdfWriter()
    writer.add_metadata({"/Title":"Illustrierte Lesestücke - Deutsche Fibel (1901)" + (" - Farbausgabe" if color else "") + (" - Silben" if args.syllables else ""), "/Author":"German Worksheets", "/Subject":"Historical source artwork, see separate image sources; color edition uses AI-assisted colorization." if color else "Original historical artwork, see separate image sources."})
    writer.append(str(build_cover(dest, color=color, syllables=args.syllables)), import_outline=False)
    writer.add_outline_item("Deckblatt", 0)
    for page_number, entry in enumerate(ENTRIES, start=1):
        path = build(*entry, color=color, syllables=args.syllables, page_number=page_number)
        page = len(writer.pages)
        writer.append(str(path), import_outline=False)
        writer.add_outline_item(entry[2], page)
    writer.set_page_label(0, 0, prefix="Deckblatt")
    writer.set_page_label(1, len(ENTRIES), style="/D", start=1)
    writer.write(dest / "alle-lesestuecke.pdf")
    sources = [
        "Illustrated reading pages — image sources",
        "German Worksheets",
        "",
        "Original engravings: A. F. Lorenzen (ed.), Deutsche Fibel, Columbus, Ohio, 1901, supplied scan.",
        "Cropped from the original printed illustrations; public domain in the United States.",
        "",
        "Additional art, photographs, and clipart:",
    ]
    if color:
        sources.extend([
            "",
            "Full-color edition: AI-assisted colorizations based on the credited original engravings and clipart.",
            "Colors are interpretive, not evidence of the original print colors. The sheep photograph,",
            "apple watercolor, and white horse painting retain their source colors. The original edition",
            "remains available separately.",
        ])
    else:
        sources.append("This original edition uses the source artwork without generative editing.")
    for credit in CREDITS.values():
        sources.extend(["", credit["title"], credit["author"]])
        if credit.get("institution"):
            sources.append(credit["institution"])
        sources.extend([f"{credit['date']} · {credit['license']}", credit["source"]])
        if credit.get("page"):
            sources.append(credit["page"])
    (dest / "image-sources.txt").write_text("\n".join(sources) + "\n", encoding="utf8")
    print(f"Built {len(ENTRIES)} illustrated reading pages.")
