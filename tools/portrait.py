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

# The moustache is the photo's own hairs, made darker, and even: each half is a blend of both
MOUSTACHE = [(254, 347), (255, 331), (266, 322), (280, 315), (285, 309), (294, 307), (303, 311), (311, 309), (318, 306), (334, 306),
             (346, 311), (359, 318), (368, 330), (371, 343), (364, 345), (357, 337), (346, 331), (336, 326), (324, 321), (310, 321),
             (305, 319), (298, 323), (288, 329), (279, 336), (270, 346)]  # where its hairs are looked for
LIPS = [(281, 337), (290, 331), (298, 324), (305, 322), (311, 324), (318, 322), (328, 324), (338, 328), (347, 333), (341, 338),
        (333, 344), (322, 349), (310, 351), (299, 350), (289, 345)]
MOUSTACHE_DENSITY = 0.9  # 0 is as in the photo, 1 is black
HAIRS = (0.1, 0.52)     # how much darker than the skin around it a spot under the nose is, from no hair to all hair
MIDDLE, HALVES, TILT = 306, (51, 56), -0.065  # x of its middle, how wide its left and right halves get, and its slope
PHOTO_HALVES = (47, 60)  # how wide they are in the photo
SHADOW = [(309, 305), (322, 303), (345, 302), (360, 311), (374, 330), (374, 348), (345, 340), (312, 326)]
SHADOW_LEVEL = 0.66  # how bright the skin in the shadow by the nose gets. The shadow makes that half look thicker
STRANDS, SEED = 0.26, 9  # how bright its lightest hairs are, and their random pattern
LIPS_LIGHT = 0.22  # how much brighter the lips get, so the moustache stands out from them


def ramp(v, ends):
    return max(0, min(1, (v - ends[0]) / (ends[1] - ends[0])))


def shape(points, soft):
    """How far inside an outline each pixel is, 0-255, with a soft edge."""
    big = Image.new("L", (photo.width * 2, photo.height * 2))
    ImageDraw.Draw(big).polygon([(x * 2, y * 2) for x, y in points], fill=255)
    return big.resize(photo.size, Image.BOX).filter(ImageFilter.GaussianBlur(soft)).load()


def hair_strands():
    """Light hairs, 0-1: random spots as big as a dot, smeared along the way a moustache grows, out from under the nose."""
    rng, spots, strands = random.Random(SEED), {}, {}
    for y in range(photo.height):
        for x in range(photo.width):
            if not moustache[x, y]:
                continue
            angle = -max(-1, min(1, (x - 306) / 10)) * 1.05
            total = 0
            for step in range(-6, 7):
                spot = int((x - math.sin(angle) * step) / cell), int((y + math.cos(angle) * step) / cell)
                total += spots.setdefault(spot, rng.random())
            strands[x, y] = total
    order = sorted(strands.values())
    ends = order[int(len(order) * 0.45)], order[int(len(order) * 0.92)]
    return {at: ramp(v, ends) for at, v in strands.items()}


def sample(values, x, y):
    """A value between pixels."""
    left, top = math.floor(x), math.floor(y)
    fx, fy = x - left, y - top
    upper, lower = [values.get((left, j), 0) * (1 - fx) + values.get((left + 1, j), 0) * fx for j in (top, top + 1)]
    return upper * (1 - fy) + lower * fy


def halves(values, x, y):
    """The values at this spot of the moustache's left half and of its right half."""
    along = abs((x - MIDDLE) / HALVES[x > MIDDLE])
    level = y - TILT * (x - MIDDLE)
    return [sample(values, MIDDLE + reach, level + TILT * reach) for reach in (-along * PHOTO_HALVES[0], along * PHOTO_HALVES[1])]


photo = Image.open(sys.argv[1]).convert("L")
wide, tall = CROP[2] - CROP[0], CROP[3] - CROP[1]
cell = wide / COLUMNS
sharp, area, edge = [photo.filter(ImageFilter.GaussianBlur(r)).load() for r in (0.6, 26, 3.2)]
# skin: the brightness of the bare skin around each spot
skin = photo.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(7)).load()
lips, moustache, shadow = shape(LIPS, 1.5), shape(MOUSTACHE, 2.2), shape(SHADOW, 3)
strands = hair_strands()
hairs = {(x, y): moustache[x, y] / 255 * ramp(1 - sharp[x, y] / max(1, skin[x, y]) + 0.12 * (strand - 0.4), HAIRS)
         for (x, y), strand in strands.items()}
tone = Image.new("F", photo.size)
out = tone.load()
for y in range(photo.height):
    for x in range(photo.width):
        v = sharp[x, y] + LOCAL * (sharp[x, y] - area[x, y]) * min(1, area[x, y] / 60) + FINE * (sharp[x, y] - edge[x, y])
        shade = SHADE * ramp(2 * sharp[x, y] - edge[x, y], SHADE_ENDS) ** 0.6 * ramp(area[x, y], SKIN)
        lit = max(ramp(v, (DARK, LIGHT)) ** LIFT, shade)
        one, other = halves(hairs, x, y)
        hair, strand = max(one, other) * 0.5 + (one + other) / 4, halves(strands, x, y)[0]
        on_lips, in_shadow = lips[x, y] / 255, shadow[x, y] / 255
        lit += max(0, SHADOW_LEVEL * min(1, skin[x, y] / 235) ** 0.8 - lit) * in_shadow * (1 - on_lips)
        lit *= 1 + LIPS_LIGHT * on_lips * (1 - hair)
        lit = min(1, lit * (1 - hair * MOUSTACHE_DENSITY) + STRANDS * strand * hair)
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
