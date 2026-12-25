"""Makes about-map.js, the dots of the About section's portrait, from a photo that stays on this computer.

    python tools/portrait.py photo.jpg      (needs Pillow: pip install pillow)

Only the size of each dot is written, never the photo. Another photo needs its own numbers below, all in its pixels.
"""
import base64
import math
import random
import sys
from PIL import Image, ImageDraw, ImageFilter

CROP = (118, 48, 490, 468)  # the head and collar: left, top, right, bottom
COLUMNS = 132               # dots across: more is clearer, fewer looks dottier
EYE = (262.5, 254)          # the pupil you fly into
DARK, LIGHT = 10, 222       # brightness (0-255) that becomes no dot, and the biggest dot
LOCAL, FINE = 0.5, 1.1      # contrast between areas of the face, and along its edges
LIFT = 0.66                 # below 1 brightens the shadows, such as the hair
SHADE, SHADE_ENDS = 0.5, (6, 60)  # shadows on the skin, such as the stubble along the jaw, never get darker than this share of
SKIN = (22, 50)                   # their own brightness. Skin is where the area around is at least this bright
SIZE = 0.9                  # how dot size follows brightness
FADE_LEFT, FADE_RIGHT, FADE_BOTTOM = (118, 150), (490, 445), (470, 395)  # where the background and the jumper melt into the black
BIGGEST, SMALLEST = 0.48, 0.09  # dot radius, as a share of the space between dots

# The beard is drawn denser than in the photo, inside these outlines. The moustache is the photo's own hairs, made darker
JAW = [(225, 308), (229, 325), (236, 342), (246, 358), (258, 369), (270, 376), (283, 385), (295, 391), (310, 394), (325, 393),
       (337, 387), (349, 380), (361, 369), (372, 358), (381, 346), (388, 334), (393, 320), (396, 304)]  # from ear to ear
# From a little outside the jaw, so it's dark right up to the edge, and back along its top
BEARD = [(312 + (x - 312) * 1.09, 330 + (y - 330) * 1.09) for x, y in JAW] + [
         (387, 301), (381, 317), (373, 329), (366, 337), (360, 345), (350, 354), (339, 360), (330, 359), (325, 354), (300, 354),
         (294, 359), (285, 360), (274, 355), (264, 347), (255, 339), (246, 329), (238, 317), (233, 305)]
GOATEE = [[(258, 340), (270, 340), (273, 360), (264, 360)], [(359, 336), (368, 338), (372, 352), (358, 356)],  # down from the moustache
          [(299, 353), (322, 351), (319, 362), (303, 362)]]  # under the lip
MOUSTACHE = [(254, 347), (255, 331), (266, 322), (280, 315), (285, 309), (294, 307), (303, 311), (311, 309), (318, 306), (334, 306),
             (346, 311), (359, 318), (368, 330), (371, 343), (364, 345), (357, 337), (346, 331), (336, 326), (324, 321), (310, 321),
             (305, 319), (298, 323), (288, 329), (279, 336), (270, 346)]  # where its hairs are looked for
LIPS = [(281, 337), (290, 331), (298, 324), (305, 322), (311, 324), (318, 322), (328, 324), (338, 328), (347, 333), (341, 338),
        (333, 344), (322, 349), (310, 351), (299, 350), (289, 345)]
FACE = JAW + [(396, 250), (225, 250)]
NECK = JAW[4:] + [(405, 330), (404, 350), (400, 400), (385, 430), (290, 430), (262, 375)]
BEARD_DENSITY, GOATEE_DENSITY, MOUSTACHE_DENSITY = 1, 0.45, 0.9  # 0 is as in the photo, 1 is black
HAIRS = (0.1, 0.52)     # how much darker than the skin around it a spot under the nose is, from no hair to all hair
STRANDS, STRANDS_LIP, SEED = 0.4, 0.26, 9  # how bright the lightest hairs of the beard and moustache are, and their random pattern
LIPS_LIGHT = 0.22  # how much brighter the lips get, so the moustache stands out from them
NECK_LIGHT = 0.42   # how much brighter the neck gets, so the beard stands out from it


def ramp(v, ends):
    return max(0, min(1, (v - ends[0]) / (ends[1] - ends[0])))


def shape(points, soft):
    """How far inside an outline each pixel is, 0-255, with a soft edge."""
    big = Image.new("L", (photo.width * 2, photo.height * 2))
    ImageDraw.Draw(big).polygon([(x * 2, y * 2) for x, y in points], fill=255)
    return big.resize(photo.size, Image.BOX).filter(ImageFilter.GaussianBlur(soft)).load()


def hair_strands():
    """Light hairs, 0-1: random spots as big as a dot, smeared along the way a beard grows, down and in towards the
    chin, and a moustache, out from under the nose."""
    rng, spots, strands = random.Random(SEED), {}, {}
    for y in range(photo.height):
        for x in range(photo.width):
            if not beard[x, y] and not moustache[x, y] and not any(g[x, y] for g in goatee):
                continue
            angle = max(-1, min(1, (x - 312) / 85)) * 0.95
            if moustache[x, y] > 60:
                angle = -max(-1, min(1, (x - 306) / 10)) * 1.05
            total = 0
            for step in range(-6, 7):
                spot = int((x - math.sin(angle) * step) / cell), int((y + math.cos(angle) * step) / cell)
                total += spots.setdefault(spot, rng.random())
            strands[x, y] = total
    order = sorted(strands.values())
    ends = order[int(len(order) * 0.45)], order[int(len(order) * 0.92)]
    return {at: ramp(v, ends) for at, v in strands.items()}


photo = Image.open(sys.argv[1]).convert("L")
wide, tall = CROP[2] - CROP[0], CROP[3] - CROP[1]
cell = wide / COLUMNS
sharp, area, edge = [photo.filter(ImageFilter.GaussianBlur(r)).load() for r in (0.6, 26, 3.2)]
# skin: the brightness of the bare skin around each spot
skin = photo.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(7)).load()
lips = shape(LIPS, 1.5)
beard, moustache, neck = shape(BEARD, 4.5), shape(MOUSTACHE, 2.2), shape(NECK, 1.2)
face, well_inside = shape(FACE, 0.8), shape(FACE, 5)
goatee = [shape(points, 3.5) for points in GOATEE]
strands = hair_strands()
tone = Image.new("F", photo.size)
out = tone.load()
for y in range(photo.height):
    for x in range(photo.width):
        v = sharp[x, y] + LOCAL * (sharp[x, y] - area[x, y]) * min(1, area[x, y] / 60) + FINE * (sharp[x, y] - edge[x, y])
        shade = SHADE * ramp(2 * sharp[x, y] - edge[x, y], SHADE_ENDS) ** 0.6 * ramp(area[x, y], SKIN)
        lit = max(ramp(v, (DARK, LIGHT)) ** LIFT, shade)
        on_face = face[x, y] / 255
        hair = max(beard[x, y] * BEARD_DENSITY, max(g[x, y] for g in goatee) * GOATEE_DENSITY) / 255
        strand, on_lips = strands.get((x, y), 0), lips[x, y] / 255
        lip = moustache[x, y] / 255 * ramp(1 - sharp[x, y] / max(1, skin[x, y]) + 0.12 * (strand - 0.4), HAIRS)
        lit *= 1 + LIPS_LIGHT * on_lips * (1 - lip)
        lit *= 1 - max(hair * (1 - on_lips), lip * MOUSTACHE_DENSITY) * on_face
        light = STRANDS * min(1, hair * 1.3) * (1 - moustache[x, y] / 255) * ramp(well_inside[x, y] / 255, (0.78, 0.96))
        lit += strand * max(light, STRANDS_LIP * lip)
        lit = min(1, lit) * (1 + NECK_LIGHT * neck[x, y] / 255 * (1 - on_face))
        out[x, y] = lit * ramp(x, FADE_LEFT) * ramp(x, FADE_RIGHT) * ramp(y, FADE_BOTTOM)

rows = round(tall / cell)
small = tone.crop(CROP).resize((COLUMNS, rows), Image.BOX).load()
radius = [min(1, small[x, y]) ** SIZE * BIGGEST for y in range(rows) for x in range(COLUMNS)]
dots = bytes(0 if r < SMALLEST else round(r / 0.5 * 255) for r in radius)

eye = [round((EYE[0] - CROP[0]) / cell, 1), round((EYE[1] - CROP[1]) / cell, 1)]
with open("about-map.js", "w", encoding="utf-8", newline="\r\n") as f:
    f.write(f"""// The dots of the About section's portrait: how big each one is, one byte per dot, row by row (base64).
// Made from the photo with tools/portrait.py, so the photo itself is never published.
// eye is where the flight heads, counted in dots from the top left.
SITE.about.map = {{
  width: {COLUMNS},
  height: {rows},
  eye: {eye},
  dots: "{base64.b64encode(dots).decode()}",
}};
""")
print(COLUMNS, "x", rows, "-", sum(1 for d in dots if d), "dots")
