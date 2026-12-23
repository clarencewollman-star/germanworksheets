"""Build the worksheet faces and normal-typing TTFs. Requires fonttools and shapely 2.x."""
from base64 import b64encode
from pathlib import Path
import math
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.svgLib.path import parse_path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import substring, unary_union

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "outputs/assets"
DEST = ROOT / "output/fonts"
source = TTFont(ASSETS / "HANDSHRIFT_complete.ttf")
cmap = source.getBestCmap()
widths = {chr(code): source["hmtx"][name][0] for code, name in cmap.items()}

# Pen paths, in the original 1000-unit coordinate system, measured from
# each character's left origin. The common writing join is at y=108.
p = {" ": "", "\u00a0": "", "#": "M-130 3L72 108", "$": "M0 108L166 199"}
i = "M0 108L193 205L65 6"
dot = "M240 316L263 350"
a = "M0 108L205 218C45 163 27 -45 168 14C216 34 265 144 205 218Q262 135 373 218"
asc = "M0 108C167 200 487 422 487 538C487 605 428 606 373 541C311 470 182 264 106 123"
s = "M0 108C182 208 277 219 514 576L-86 -362"
# Use one relative path for the identical loop and arch in v and w.
v_finish = "l-142 -199c68 89 169 74 130 13c-24 -36 -79 -5 -35 53c68 102 129 150 177 142c85 -14 29 -114 -103 -209"
d = "M0 108L194 205L68 6C220 61 558 447 562 546C563 622 353 588 348 410C345 304 457 306 565 371"
r = "M0 108L181 205L54 5C112 92 249 85 214 19C192 -19 132 12 172 68L276 192Q288 208 308 205"
o = "M0 108L191 198C64 140 44 4 127 4C211 4 313 214 232 214Q206 214 191 198"
sz = "M0 108C200 209 304 283 466 575L-145 -362M401 468C504 603 701 486 467 361C299 242 435 514 500 379C565 312 400 -6 278 4C148 14 250 220 549 344"
p.update({
 "a":a+"C274 81 213 -42 338 26L487 108",
 "b":asc+"C30 -32 264 -38 276 174Q292 64 423 108",
 "c":i+"L258 108",
 "d":d+"M177 3L371 108","ï":d,
 "e":i+"M280 205L153 6L346 108",
 "f":"M0 108C170 208 526 390 518 541C515 605 447 610 386 532L-158 -363M54 75Q-16 -46 112 22L273 108",
 "g":a+"L59 -278C-85 -459 -183 -325 -45 -203Q103 -51 403 108",
 "h":"M0 108C163 200 524 364 519 535C518 620 422 595 362 493L57 -102C-49 -317 -178 -460 -186 -327Q-191 -147 305 108",
 "i":i+"L258 108"+dot,
 "j":"M0 108L193 205L-64 -327C-182 -497 -295 -162 283 108"+dot,
 "k":"M0 108C277 292 397 348 525 585L143 6M435 449C621 694 776 389 209 106M126 110C50 28 224 -36 477 108",
 "l":asc+"C61 40 89 2 153 4C199 5 296 66 369 108",
 "m":i+"L405 205L275 6L615 205L487 6L680 108",
 "n":i+"L405 205L275 6L469 108",
 "o":o+"C147 149 190 11 353 108",
 "p":"M0 108L166 205C62 133 51 -37 191 58C252 100 343 167 334 198C319 246 237 215 200 121C144 -8 -25 -373 -113 -369C-188 -366 -199 -265 -46 -149Q117 -25 363 108",
 "q":a+"L-18 -362M230 6L421 108",
 "r":r+"Q299 75 402 108","Ø":r+"Q311 128 395 202",
 "s":s+"M149 6L345 108",
 "+":"M0 108C116 171 262 290 270 162C276 69 133 -46 93 30C57 98 150 200 226 332C312 482 417 595 475 584C576 566 467 409 354 367",
 "t":s.split('L')[0]+"L149 6M117 106C29 20 239 -8 416 108",
 "u":i+"L406 205L275 6L474 108M275 366C225 281 385 275 514 368",
 "v":"M0 108L184 205"+v_finish+"L407 108",
 "w":i+"L355 205"+v_finish+"L578 108",
 "x":"M0 108L171 202C66 145 47 -22 166 27C336 93 226 216 114 21C70 -55 -66 -185 -66 -299C-66 -467 306 -305 249 -149Q213 -55 101 -183M65 -47Q239 0 394 108",
 "y":"M0 108L170 205L33 6C119 95 225 80 186 19C162 -17 105 14 151 78C211 171 328 263 351 168C369 106 244 -72 116 -266C-77 -551 -246 -215 453 108",
 "z":"M0 108C133 182 275 266 279 166C281 94 144 -46 132 40C125 105 320 140 241 13C133 -158 33 -366 -45 -366C-179 -366 -74 -159 241 13L418 108",
 "ß":sz+"M405 6L603 108","à":sz,
 "ü":i+"L406 205L275 6L474 108",
 "ú":o+"C152 151 179 51 316 171",
})
p["ç"]=p["v"].split("L407")[0]
p["é"]=p["w"].split("L578")[0]
p["Û"]=p["+"]+"M222 6L374 108"
p["`"]="M0 108L193 205L65 6L261 108C429 204 667 379 667 532C667 614 578 603 536 532L170 -186C42 -433 -21 -397 -20 -311Q-17 -139 453 108"
p["<"]=s+"M149 6L464 205L338 6L532 108C696 195 937 388 937 532C937 614 846 603 805 532L439 -186C311 -433 248 -397 249 -311Q251 -139 718 108"
for base,marked,x in [("a","ä",245),("o","ö",208),("ü","ü",270)]:
    p[marked]=p[base]+f"M{x} 285l28 42m44 -42l28 42"

# Capitals and their alternate endings.
bowl="M518 585C136 459 202 208 510 235C616 244 850 413 850 526C850 605 767 606 702 515C598 378 464 7 236 3C-28 -7 59 148 337 48"
f_cap="M236 151C258 279 50 224 58 121C63 2 214 -45 296 73C405 230 432 469 692 580Q608 340 870 580M373 328C247 199 494 221 634 325"
i_cap="C2 216 -6 -16 234 6C445 19 493 326 706 582C539 401 486 435 462 539"
o_cap="M525 564C295 432 72 263 72 91C72 -80 278 7 415 212C497 338 693 619 562 582Q539 578 525 564C487 523 500 469 555 478Q659 468 705 565"
ss_cap="M55 6C171 275 369 582 493 578C660 574 386 42 252 16C-24 -56 496 420 665 578Q596 329 853 580"
u_cap="M55 6c143 282 301 579 437 579c125 0 -135 -304 -195 -423c-61 -119 2 -204 82 -131c84 77 237 383 315 553c-29 -160 148 -109 156 -26c8 71 -63 40 -115 -68l-198 -366c-91 -173 58 -109 225 -16"
v_cap="M5 6C123 396 490 655 517 551C546 474 209 161 129 6C236 147 348 73 288 15C240 -23 194 46 284 115C445 330 651 605 792 585C977 581 690 234 362 6"
w_cap="M21 6C133 374 453 673 471 564C490 440 220 -11 139 9C34 35 264 288 475 430C815 651 440 178 328 6C435 147 547 73 487 15C439 -23 393 46 483 115C644 330 816 605 957 585C1116 583 876 244 552 6"
p.update({
 "A":"M510 585C266 504 71 162 76 68C85 -163 562 342 510 585Q604 458 711 579C582 425 421 209 359 115Q262 -88 584 108",
 "B":bowl+"C476 -7 584 35 599 152C642 85 683 82 744 108",
 "C":"M782 572C592 444 585 10 296 9C-65 5 242 167 438 49Q597 -58 870 108M782 572Q763 361 963 575",
 "D":"M49 8C132 128 203 254 327 258C475 265 256 -68 421 28C614 166 865 620 612 580C454 554 474 292 663 286Q774 273 837 394",
 "E":"M337 581C-34 418 -18 209 299 225C466 229 684 404 682 530C678 643 567 574 484 432L92 -194C-40 -428 272 -382 369 -196Q473 -33 260 -159M165 119Q-6 -22 302 15L504 108",
 "F":f_cap+"M393 5L585 108",
 "G":"M591 584C353 553 24 269 26 72C27 -76 381 4 591 584C588 414 776 475 784 558C792 629 716 599 662 490L192 -254C54 -447 -84 -397 24 -226Q99 -105 534 108",
 "H":"M385 579C-78 414 32 209 363 223C588 228 824 558 686 582C577 617 384 280 165 -137C-53 -550 -131 -327 53 -144Q145 -51 510 108",
 "I":"M137 211"+i_cap+"Q409 662 202 460M345 5L527 108",
 "J":"M272 433C361 634 477 623 503 509Q533 366 766 585C571 364 503 137 309 -202C163 -452 -34 -359 62 -191Q109 -109 526 108",
 "K":"M554 442C177 329 10 125 129 37C298 -87 431 398 697 575Q643 408 889 579M538 445C825 482 690 290 537 216C383 140 539 380 568 217C597 75 228 -107 699 108",
 "L":bowl+"C467 -10 504 5 695 108",
 "M":"M24 6C149 340 332 570 468 577C611 583 342 5 183 6C42 7 473 517 635 581C838 659 558 12 405 6C235 0 663 439 815 580C786 424 963 475 971 558C979 629 889 599 863 490L695 122Q609 -93 927 108",
 "N":"M9 6C116 353 341 586 480 578C622 569 353 6 208 6C65 6 478 451 635 578C606 424 783 475 791 558C799 629 709 599 683 490L509 132Q412 -97 727 108",
 "O":o_cap+"M272 6L468 108",
 "P":"M87 472C221 608 406 643 349 479C293 334 523 545 587 586L28 -365M312 108C575 158 809 398 781 527C728 746 508 320 312 108M239 126Q113 -119 628 108",
 "Q":"M576 589C321 458 70 251 74 92C78 -77 407 -28 601 553M576 589Q636 465 784 580L144 -366M396 6L587 108",
 "R":"M9 6C219 640 696 722 554 439C484 298 289 6 188 6C-13 6 512 625 719 579C917 535 642 257 564 211C417 148 551 371 586 218C642 87 205 -113 734 108",
 "S":ss_cap+"M351 5L568 108",
 "T":"M20 474C414 800 68 420 290 429C392 433 487 483 493 561C498 623 423 601 390 490L83 6M63 135Q-115 -44 360 108",
 "U":u_cap,"V":v_cap+"M455 6L664 108","W":w_cap+"M645 6L863 108",
 "X":"M142 352C299 592 629 701 517 405C452 236 302 2 145 5Q51 5 62 100M757 397C1048 942 303 165 320 45Q324 -44 615 108",
 "Y":"M-17 6C97 304 353 591 493 576C596 565 239 198 88 6C195 147 307 73 247 15C199 -23 153 46 243 115C437 330 628 603 769 583Q844 580 754 459L286 -227C92 -516 -49 -312 148 -130Q254 -36 602 108",
 "Z":"M128 424C373 710 693 578 382 287C210 126 56 46 103 132C150 232 321 176 244 42L44 -280C-100 -485 -305 -306 -39 -121Q56 -54 356 108",
})
p.update({"í":p["D"],"|":f_cap,"ó":p["I"].split("M345")[0],"õ":o_cap,"Ù":ss_cap,
          "æ":v_cap,"è":w_cap,"Ü":u_cap.replace("M55", "M7")})
p["D"]+="M465 6L666 108"
for base,marked,x in [("A","Ä",570),("O","Ö",538),("õ","ø",538),("Ü","Ü",552)]:
    p[marked]=p[base]+f"M{x} 625l29 46m43 -46l29 46"

p.update({
 "0":"M297 516C124 516 -71 5 125 5C290 5 480 516 297 516",
 "1":"M49 324L290 517L29 5",
 "2":"M206 440C300 626 511 490 331 326L26 5C313 271 88 -138 346 74",
 "3":"M161 428C246 628 542 441 224 296C54 182 257 472 281 306C322 198 113 -81 32 37Q-18 128 92 174",
 "4":"M285 515C185 355 86 208 42 215C-4 222 24 314 108 278Q274 216 310 254M320 391L72 5",
 "5":"M438 506Q282 391 274 513L130 306C470 577 298 5 63 5C-61 5 72 226 122 167",
 "6":"M383 433C479 657 132 414 49 150C-35 -124 285 40 295 242Q299 385 78 221",
 "7":"M68 434C252 646 103 318 357 516L26 5",
 "8":"M267 287C531 387 435 524 335 519C73 507 471 40 98 5C-63 -10 25 190 267 287",
 "9":"M28 85C-25 -118 294 85 377 383C443 629 118 509 120 269Q123 122 350 304",
 ".":"M52 25l12 39",",":"M70 -130L219 56",":":"M78 26l24 36M175 186l22 36",
 ";":"M70 -130L219 56M292 185l23 36","!":"M79 24l20 36M164 190L405 581",
 "?":"M216 469C291 640 578 596 353 423C-182 138 334 81 349 243M91 10l18 36",
 "-":"M51 109L249 164M51 182L249 237","'":"M210 381L331 586",
 "(":"M680 607C475 742 33 -261 392 31",")":"M440 605C686 824 386 -42 103 -30Q69 -23 94 34",
 "/":"M69 6L604 581",'"':"M68 -80l142 184M167 -80l142 184",
})
for ch in "’‘´":p[ch]=p["'"]
for ch in "“”":p[ch]="M87 380l122 201M185 380l122 201"
p["„"]=p['"']
p["‚"]=p[","]
p["…"]="M51 12l15 30M184 12l15 30M317 12l15 30"


def pen_lines(path):
    pen = RecordingPen()
    parse_path(path, pen)
    for cmd, points in pen.value:
        if cmd == "moveTo":
            line = [points[0]]
        elif cmd == "lineTo":
            line.append(points[0])
        elif cmd in ("curveTo", "qCurveTo"):
            controls = [line[-1], *points]
            n = len(points)
            for j in range(1, 41):
                t = j/40
                weights = [math.comb(n,k)*(1-t)**(n-k)*t**k for k in range(n+1)]
                line.append(tuple(sum(v*w for v,w in zip(axis,weights)) for axis in zip(*controls)))
        elif cmd == "endPath":
            yield LineString(line)


# Interior spaces in the printed stroke, including the alternate letterforms.
# The centerline alone can look fine even when the stroke fills a small loop.
LOOP_COUNTS = {
    **dict.fromkeys("ACDEJPQSTUVÄÜíÙæabdïfjklqrØ+vwxçéÛä03469", 1),
    **dict.fromkeys("BHKLNORWYZÖõøèghopyzöúßà`<8", 2),
    "G": 3, "M": 3,
}


def check_loops(ch, ink):
    rings = [Polygon(r) for poly in getattr(ink, "geoms", [ink]) for r in poly.interiors]
    # Require about 0.9 pt of clear space even at the 30 pt worksheet size.
    if len(rings) != LOOP_COUNTS.get(ch, 0) or any(r.buffer(-15).is_empty for r in rings):
        raise ValueError(f"Check the printed loops in {ch!r}")
    if ch in "Qq":
        stem, branch = list(pen_lines(p[ch]))[-2:]
        if stem.distance(Point(branch.coords[0])) > 1:
            raise ValueError(f"Exit stroke must begin on the stem in {ch!r}")


# The practice sample has 15 px of ink and 9 px of space, with a 3 px
# stroke at a capital height of 138 px (about 590 font units).
DASH_LENGTH = 65
DASH_GAP = 39
DASH_RADIUS = 6.5


def dash_segments(line):
    """Fit whole repeats between corners without stretching straight strokes."""
    points = list(line.coords)
    start = 0
    for i in range(1, len(points)):
        if i + 1 < len(points):
            a, b, c = points[i-1:i+2]
            u = complex(*b) - complex(*a)
            v = complex(*c) - complex(*b)
            delta = v * u.conjugate()
            if abs(math.atan2(delta.imag, delta.real)) < 1.05:
                continue
        run = LineString(points[start:i+1])
        start = i
        if run.length < DASH_LENGTH * 1.25:
            yield run
            continue
        # Two half dashes meet at the tip of an angled stroke, or where
        # two consecutive lowercase letters connect at the writing line.
        period = DASH_LENGTH + DASH_GAP
        count = max(1, round(run.length / period))
        spacing = run.length/count
        half = spacing * DASH_LENGTH / (2 * period)
        for k in range(count+1):
            center = k*spacing
            yield substring(run, max(0, center-half), min(run.length, center+half))


def outline(path, dashed, ch=None):
    pen = TTGlyphPen(None)
    shapes = []
    for line in pen_lines(path):
        if not dashed:
            shapes.append(line.buffer(10.5,quad_segs=6))
        else:
            previous = None
            for dash in dash_segments(line):
                # Close the wedge left by the flat caps at sharp turns.
                if previous == dash.coords[0]:
                    shapes.append(Point(previous).buffer(DASH_RADIUS, quad_segs=4))
                shapes.append(dash.buffer(DASH_RADIUS, cap_style="flat"))
                previous = dash.coords[-1]
    if shapes:
        shape = unary_union(shapes).simplify(.52)
        if not dashed and ch is not None:
            check_loops(ch, shape)
        for polygon in getattr(shape,"geoms",[shape]):
            polygon = orient(polygon, sign=-1)
            for ring in [polygon.exterior,*polygon.interiors]:
                coords = list(ring.coords)
                pen.moveTo(coords[0])
                for point in coords[1:-1]:
                    pen.lineTo(point)
                pen.closePath()
    return pen.glyph()


def make_font(dashed):
    family = "Handschrift Trace" + (" Dashed" if dashed else "")
    key = family.replace(" ","")
    names = {ch:"uni%04X"%ord(ch) for ch in p}
    glyphs = {".notdef":outline("M50 0L50 500L350 500L350 0L50 0",False)}
    metrics = {".notdef":(400,40)}
    for ch,path in p.items():
        glyphs[names[ch]] = g = outline(path,dashed,ch)
        g.recalcBounds(None)
        metrics[names[ch]] = (widths[ch],g.xMin)
    fb = FontBuilder(1000,isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({ord(ch):name for ch,name in names.items()})
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800,descent=-420)
    fb.setupNameTable(dict(familyName=family,styleName="Regular",fullName=family,
                     psName=key,uniqueFontIdentifier=key+"-1.004",version="Version 1.004",
                     copyright="Based on Handschrift_complete. Die Handschrift der Hutterischen Brüder. Alle Rechte bei Frakturschriften. (edited by BSC)"))
    fb.setupOS2(sTypoAscender=800,sTypoDescender=-420,usWinAscent=800,usWinDescent=420)
    fb.setupPost()
    fb.font["head"].fontRevision = 1.004
    fb.font["head"].created = fb.font["head"].modified = 3850070400
    fb.font.recalcTimestamp = False
    return fb, key, names


def add_typing_rules(font, names):
    """Map plain German text to the same forms as convertHandschrift.
    The worksheet CSS uses the legacy slots directly and skips this step.
    """
    slots = "#$`<+ïØàí|óõøÙçéæèúÛ"
    for table in font["cmap"].tables:
        for ch in slots:
            table.cmap.pop(ord(ch), None)
    def glyphs(chars):
        return " ".join(names[c] for c in chars)

    lower = "abcdefghijklmnopqrstuvwxyzäöüß"
    letters = lower + "ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ" + slots
    rules = [
        "languagesystem DFLT dflt; languagesystem latn dflt;",
        f"@word = [{glyphs(letters)}];",
        "feature rlig {",
        f"sub {glyphs('sch')} by {names['<']};",
        f"sub {glyphs('ch')} by {names['`']};",
    ]
    lookups = []
    def boundary(tag, pairs, start=False, end=False):
        chars = "".join(pairs)
        rules.append(f"@{tag} = [{glyphs(chars)}];")
        lookups.append(f"lookup {tag}Forms {{")
        for ch, replacement in pairs.items():
            lookups.append(f"sub {names[ch]} by {glyphs(replacement)};")
        lookups.append(f"}} {tag}Forms;")
        rules.append(f"lookup {tag}Context {{")
        if start:
            rules.append(f"ignore sub @word @{tag}';")
        if end:
            rules.append(f"ignore sub @{tag}' @word;")
        rules.append(f"sub @{tag}' lookup {tag}Forms;")
        rules.append(f"}} {tag}Context;")

    boundary("alone",dict(zip("DFIOÖSvwVW","í|óõøÙçéæè")),True,True)
    rules.extend([
        "lookup exceptions {",
        f"ignore sub @word {names['W']} {names['o']}', {names['W']} {names['o']}' @word;",
        f"sub {names['W']} {names['o']}' by {names['ú']};",
        f"sub {glyphs('Todes')}' {glyphs('tal')} by {names['Û']};",
        "} exceptions;",
    ])
    boundary("last",dict(zip("sdrß","+ïØà")),end=True)
    boundary("singleU",{"ü":"ü$"},True,True)
    boundary("finish",{c:c+"$" for c in "cemniu"},end=True)
    boundary("entry",{c:"#"+c for c in lower+"`+ïØàçé"},start=True)
    rules.append("} rlig;")
    addOpenTypeFeaturesFromString(font,"\n".join(lookups+rules))


if __name__ == "__main__":
    DEST.mkdir(exist_ok=True,parents=True)
    css = ["/* Generated from scripts/build-handschrift-trace.py */"]
    for dashed in (False,True):
        fb, key, names = make_font(dashed)
        path = DEST / (key+".ttf")
        fb.save(path)
        data = b64encode(path.read_bytes()).decode()
        add_typing_rules(fb.font, names)
        fb.save(path)
        css.append(f"@font-face{{font-family:{key};src:url(data:font/ttf;base64,{data}) format('truetype');font-display:block}}")
    (ASSETS/"handschrift-trace.css").write_text("\n".join(css)+"\n",encoding="utf-8",newline="\n")
