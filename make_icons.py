#!/usr/bin/env python3
"""Generate the app icons, with no imaging library on this machine.

One mark — a magnifier on the brand orange — at the sizes the installers ask
for. Two shapes are produced:

  * rounded, transparent outside the corners, for Safari's Home Screen icon
  * full-bleed square with the mark inset, marked `maskable`, because Android
    crops icons to its own shape and would otherwise clip a rounded one twice

Run it only when the mark changes; the PNGs are committed.

    python3 make_icons.py
"""

import math
import struct
import zlib

BRAND = (0xd6, 0x3f, 0x1f)
WHITE = (0xff, 0xff, 0xff)


def render(size, rounded=True, mark_scale=0.62):
    radius = size * 0.22
    ring_r = size * mark_scale * 0.30
    cx = cy = size / 2 - size * mark_scale * 0.06
    stroke = max(2.0, size * mark_scale * 0.098)
    handle_to = size / 2 + size * mark_scale * 0.30

    def in_tile(x, y):
        if not rounded:
            return True
        if radius <= x <= size - 1 - radius or radius <= y <= size - 1 - radius:
            return True
        ax = radius if x < radius else size - 1 - radius
        ay = radius if y < radius else size - 1 - radius
        return (x - ax) ** 2 + (y - ay) ** 2 <= radius ** 2

    def on_mark(x, y):
        if abs(math.hypot(x - cx, y - cy) - ring_r) <= stroke / 2:
            return True
        x0, y0 = cx + ring_r * 0.707, cy + ring_r * 0.707
        dx, dy = handle_to - x0, handle_to - y0
        t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)
        if not 0 <= t <= 1:
            return False
        return math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)) <= stroke / 2

    rows = bytearray()
    for y in range(size):
        rows.append(0)                       # PNG filter: none
        for x in range(size):
            if not in_tile(x, y):
                rows += bytes((0, 0, 0, 0))
            elif on_mark(x, y):
                rows += bytes(WHITE) + b'\xff'
            else:
                rows += bytes(BRAND) + b'\xff'

    def chunk(tag, data):
        return (struct.pack('>I', len(data)) + tag + data
                + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff))

    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(rows), 9))
            + chunk(b'IEND', b''))


if __name__ == '__main__':
    for name, size, rounded, scale in [
        ('apple-touch-icon.png', 180, True, 0.62),
        ('apple-touch-icon-precomposed.png', 180, True, 0.62),
        ('favicon.ico', 64, True, 0.62),
        ('icon-192.png', 192, True, 0.62),
        ('icon-512.png', 512, True, 0.62),
        ('icon-maskable-512.png', 512, False, 0.44),   # inset for Android's crop
    ]:
        open(name, 'wb').write(render(size, rounded, scale))
        print('wrote', name)
