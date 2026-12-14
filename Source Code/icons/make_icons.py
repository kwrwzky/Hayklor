"""Hayklor icon pipeline — owner: Kwrwzky.
Source artwork: hayklor-source.jpg (1024x1046). Produces every icon the app uses:
  www/brand/hayklor-icon-512.png / -128.png            (framed, transparent corners)
  android/res/mipmap-*/ic_launcher.png                   (legacy, framed)
  android/res/mipmap-*/ic_launcher_fg.png                (adaptive foreground, full-bleed, frame outside every mask)
  android/res/drawable-xxhdpi/splash_logo.png
  Hayklor-icon-512.png (next to this script)
Method: square crop centred on the gold frame → outer frame edge traced with 1440 rays (first warm-gold pixel from
outside), smoothed and rasterised at 4x → linear-light, alpha-premultiplied Lanczos resampling → light unsharp mask.
Usage:  python3 make_icons.py            (run from anywhere)"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
S, CX, CY = 1016, 509, 516                     # square crop around the frame (frame outer box x 8..1010, y 10..1022)

def srgb_to_lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin_to_srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)

def trace_alpha(rgb):
    a = rgb.astype(np.float32)
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    gold = (lum >= 100) & (a[..., 0] >= a[..., 2] + 18)
    c0 = (S - 1) / 2.0; N = 1440; r_out = np.full(N, np.nan)
    for i in range(N):
        th = 2 * math.pi * i / N; c, s = math.cos(th), math.sin(th); r = 760.0
        while r > 430:
            xi, yi = int(round(c0 + r * c)), int(round(c0 + r * s))
            if 0 <= xi < S and 0 <= yi < S and gold[yi, xi]:
                r_out[i] = r; break
            r -= 0.5
    idx = np.arange(N); ok = ~np.isnan(r_out)
    r_f = np.interp(idx, idx[ok], r_out[ok], period=N)
    med = np.array([np.median(np.take(r_f, range(i - 6, i + 7), mode='wrap')) for i in range(N)])
    sm = np.array([np.mean(np.take(med, range(i - 4, i + 5), mode='wrap')) for i in range(N)])
    K = 4; big = Image.new('L', (S * K, S * K), 0)
    pts = [((c0 + (sm[i] + 0.6) * math.cos(2 * math.pi * i / N)) * K, (c0 + (sm[i] + 0.6) * math.sin(2 * math.pi * i / N)) * K) for i in range(N)]
    ImageDraw.Draw(big).polygon(pts, fill=255)
    return np.clip(np.asarray(big.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255.0, 0, 1)

def resize_hq(rgb_u8, a01, size, sharpen=True):
    lin = srgb_to_lin(rgb_u8.astype(np.float32) / 255.0)
    if a01 is not None: lin = lin * a01[..., None]
    out = np.stack([np.asarray(Image.fromarray(lin[..., i].astype(np.float32), 'F').resize((size, size), Image.LANCZOS)) for i in range(3)], -1)
    if a01 is not None:
        a = np.clip(np.asarray(Image.fromarray(a01.astype(np.float32), 'F').resize((size, size), Image.LANCZOS)), 0, 1)
        out = np.where(a[..., None] > 1e-4, out / np.maximum(a[..., None], 1e-4), 0)
    img = Image.fromarray((np.clip(lin_to_srgb(np.clip(out, 0, 1)), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    if sharpen: img = img.filter(ImageFilter.UnsharpMask(radius=0.6 + 0.6 * (size / 512), percent=55, threshold=1))
    if a01 is None: return img
    img = img.convert('RGBA'); img.putalpha(Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'L')); return img

def main():
    src = Image.open(os.path.join(HERE, 'hayklor-source.jpg')).convert('RGB')
    rgb = np.asarray(src.crop((CX - S // 2, CY - S // 2, CX - S // 2 + S, CY - S // 2 + S)))
    alpha = trace_alpha(rgb)
    out = {}
    def save(img, *path):
        p = os.path.join(*path); os.makedirs(os.path.dirname(p), exist_ok=True); img.save(p, optimize=True); out[p] = img.size
    save(resize_hq(rgb, alpha, 512), HERE, 'Hayklor-icon-512.png')
    save(resize_hq(rgb, alpha, 512), ROOT, 'www', 'brand', 'hayklor-icon-512.png')
    save(resize_hq(rgb, alpha, 128), ROOT, 'www', 'brand', 'hayklor-icon-128.png')
    save(resize_hq(rgb, alpha, 288), ROOT, 'android', 'res', 'drawable-xxhdpi', 'splash_logo.png')
    C = 1140; canvas = np.empty((C, C, 3), np.uint8); canvas[:] = (11, 23, 48); o = (C - S) // 2; canvas[o:o + S, o:o + S] = rgb
    for dp, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        save(resize_hq(rgb, alpha, int(48 * k)), ROOT, 'android', 'res', 'mipmap-' + dp, 'ic_launcher.png')
        save(resize_hq(canvas, None, int(108 * k)), ROOT, 'android', 'res', 'mipmap-' + dp, 'ic_launcher_fg.png')
    for p, s in out.items(): print('%-70s %s' % (os.path.relpath(p, ROOT), s))

if __name__ == '__main__':
    main()
