import math
import os
import struct
import zlib

def make_png(width, height, get_pixel):
    # PNG signature
    png = b'\x89PNG\r\n\x1a\n'
    
    # IHDR chunk
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    ihdr_crc = struct.pack('>I', zlib.crc32(b'IHDR' + ihdr_data) & 0xffffffff)
    png += struct.pack('>I', len(ihdr_data)) + b'IHDR' + ihdr_data + ihdr_crc
    
    # IDAT chunk (scanlines with filter byte 0)
    raw_data = bytearray()
    for y in range(height):
        raw_data.append(0)  # filter type 0: None
        for x in range(width):
            r, g, b, a = get_pixel(x, y, width, height)
            raw_data.extend((r, g, b, a))
            
    compressed = zlib.compress(bytes(raw_data), 9)
    idat_crc = struct.pack('>I', zlib.crc32(b'IDAT' + compressed) & 0xffffffff)
    png += struct.pack('>I', len(compressed)) + b'IDAT' + compressed + idat_crc
    
    # IEND chunk
    iend_crc = struct.pack('>I', zlib.crc32(b'IEND') & 0xffffffff)
    png += struct.pack('>I', 0) + b'IEND' + iend_crc
    
    return png

def render_church_icon(x, y, w, h, is_maskable=False):
    # Normalize coordinates to 0..1
    nx = x / float(w)
    ny = y / float(h)
    
    # Radius of rounded corner
    # Base background: Deep Navy (#081C38 -> 8, 28, 56) to (#0E2D57 -> 14, 45, 87)
    # Maskable icons need no transparent padding, standard icons have rounded corners
    bg_r = int(8 + (14 - 8) * (1.0 - ny))
    bg_g = int(28 + (45 - 28) * (1.0 - ny))
    bg_b = int(56 + (87 - 56) * (1.0 - ny))
    
    corner_r = 0.22 if not is_maskable else 0.0
    # Check rounded rect
    if not is_maskable:
        # Distance to rounded corner
        cx = 0.5
        cy = 0.5
        dx = max(abs(nx - 0.5) - (0.5 - corner_r), 0.0)
        dy = max(abs(ny - 0.5) - (0.5 - corner_r), 0.0)
        dist = math.sqrt(dx * dx + dy * dy)
        if dist > corner_r:
            return 0, 0, 0, 0
            
    # Church Arch Portal
    # Arch center at (0.5, 0.46), radius 0.28
    # Arch outline:
    arch_cx = 0.5
    arch_top_cy = 0.46
    arch_r = 0.26
    stroke_w = 0.022
    
    in_arch_stroke = False
    if ny <= arch_top_cy:
        adist = math.sqrt((nx - arch_cx)**2 + (ny - arch_top_cy)**2)
        if abs(adist - arch_r) <= stroke_w:
            in_arch_stroke = True
    elif ny <= 0.76:
        if abs(abs(nx - arch_cx) - arch_r) <= stroke_w:
            in_arch_stroke = True
            
    # Gold Cross
    # Vertical beam: nx between 0.465 and 0.535, ny between 0.30 and 0.68
    # Horizontal beam: nx between 0.34 and 0.66, ny between 0.42 and 0.49
    in_vert_beam = (0.465 <= nx <= 0.535 and 0.30 <= ny <= 0.68)
    in_horiz_beam = (0.34 <= nx <= 0.66 and 0.42 <= ny <= 0.49)
    in_cross = in_vert_beam or in_horiz_beam
    
    # Base altar steps
    in_base = (0.28 <= nx <= 0.72 and 0.74 <= ny <= 0.77) or (0.35 <= nx <= 0.65 and 0.78 <= ny <= 0.80)
    
    # Center white jewel
    jewel_dist = math.sqrt((nx - 0.5)**2 + (ny - 0.455)**2)
    in_jewel = jewel_dist <= 0.03
    
    if in_jewel:
        return 255, 255, 255, 255
    elif in_cross:
        # Gold Gradient (#FDE68A to #D97706)
        t = (ny - 0.30) / 0.38
        cr = int(253 * (1 - t) + 217 * t)
        cg = int(230 * (1 - t) + 119 * t)
        cb = int(138 * (1 - t) + 6 * t)
        return cr, cg, cb, 255
    elif in_base:
        return 245, 158, 11, 220
    elif in_arch_stroke:
        return 56, 189, 248, 140
    else:
        # Subtle outer halo ring
        ring_dist = math.sqrt((nx - 0.5)**2 + (ny - 0.5)**2)
        if abs(ring_dist - 0.42) <= 0.006:
            return 56, 189, 248, 60
        return bg_r, bg_g, bg_b, 255

def main():
    os.makedirs('public', exist_ok=True)
    
    print('Generating pwa-192x192.png...')
    png192 = make_png(192, 192, lambda x, y, w, h: render_church_icon(x, y, w, h, False))
    with open('public/pwa-192x192.png', 'wb') as f:
        f.write(png192)
        
    print('Generating pwa-512x512.png...')
    png512 = make_png(512, 512, lambda x, y, w, h: render_church_icon(x, y, w, h, False))
    with open('public/pwa-512x512.png', 'wb') as f:
        f.write(png512)
        
    print('Generating pwa-maskable-512x512.png...')
    png_maskable = make_png(512, 512, lambda x, y, w, h: render_church_icon(x, y, w, h, True))
    with open('public/pwa-maskable-512x512.png', 'wb') as f:
        f.write(png_maskable)
        
    print('Generating apple-touch-icon.png...')
    png_apple = make_png(180, 180, lambda x, y, w, h: render_church_icon(x, y, w, h, False))
    with open('public/apple-touch-icon.png', 'wb') as f:
        f.write(png_apple)
        
    print('Done generating all PWA PNG icons!')

if __name__ == '__main__':
    main()
