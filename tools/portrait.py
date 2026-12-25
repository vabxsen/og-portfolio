"""Makes about-map.js, the dots of the About section's portrait, from a photo that stays on this computer.

    python tools/portrait.py photo.jpg      (needs Pillow: pip install pillow)

Only the size of each dot is written, never the photo. Another photo needs its own numbers below, all in its pixels.
"""
import base64
import sys
from PIL import Image, ImageFilter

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


def ramp(v, ends):
    return max(0, min(1, (v - ends[0]) / (ends[1] - ends[0])))


photo = Image.open(sys.argv[1]).convert("L")
sharp, area, edge = [photo.filter(ImageFilter.GaussianBlur(r)).load() for r in (0.6, 26, 3.2)]
tone = Image.new("F", photo.size)
out = tone.load()
for y in range(photo.height):
    for x in range(photo.width):
        v = sharp[x, y] + LOCAL * (sharp[x, y] - area[x, y]) * min(1, area[x, y] / 60) + FINE * (sharp[x, y] - edge[x, y])
        shade = SHADE * ramp(2 * sharp[x, y] - edge[x, y], SHADE_ENDS) ** 0.6 * ramp(area[x, y], SKIN)
        out[x, y] = max(ramp(v, (DARK, LIGHT)) ** LIFT, shade) * ramp(x, FADE_LEFT) * ramp(x, FADE_RIGHT) * ramp(y, FADE_BOTTOM)

wide, tall = CROP[2] - CROP[0], CROP[3] - CROP[1]
cell = wide / COLUMNS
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
