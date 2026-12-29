"""
Optimasi seluruh gambar situs di public/assets/img.

Untuk setiap berkas gambar (jpg/jpeg/png/webp) dibuat varian responsif
480 / 800 / 1200 px dalam dua format: WebP dan AVIF. Hasil disimpan di
public/assets/img/opt/ dan dicatat pada src/data/image-manifest.json
(dipakai lapisan React untuk menyusun <picture> + srcset).

Berkas asli tidak diubah: tetap menjadi fallback terakhir.

Pakai:
    python scripts/optimize_images.py
"""

import json
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
SRC_DIR = os.path.join(PUBLIC, "assets", "img")
OUT_DIR = os.path.join(SRC_DIR, "opt")
MANIFEST = os.path.join(ROOT, "src", "data", "image-manifest.json")

WIDTHS = [480, 800, 1200]
WEBP_QUALITY = 72
AVIF_QUALITY = 55
AVIF_SPEED = 6
SOURCE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
MIN_FREE_BYTES = 30 * 1024 * 1024


def free_bytes():
    return shutil.disk_usage(ROOT).free


def to_rgb(image):
    if image.mode == "RGBA":
        background = Image.new("RGB", image.size, (255, 255, 255))
        background.paste(image, mask=image.split()[-1])
        return background
    if image.mode != "RGB":
        return image.convert("RGB")
    return image


def main():
    if not os.path.isdir(SRC_DIR):
        sys.exit(f"Folder tidak ditemukan: {SRC_DIR}")

    # Bersihkan varian lama supaya tidak ada berkas 640/1080 yang tertinggal.
    if os.path.isdir(OUT_DIR):
        shutil.rmtree(OUT_DIR)
    os.makedirs(OUT_DIR, exist_ok=True)

    files = sorted(
        name
        for name in os.listdir(SRC_DIR)
        if os.path.isfile(os.path.join(SRC_DIR, name))
        and os.path.splitext(name)[1].lower() in SOURCE_EXT
    )

    # Dua sumber bisa punya stem sama (mis. hero.jpg dan hero.webp). Beri akhiran
    # ekstensi supaya variannya tidak saling menimpa.
    stems = [os.path.splitext(name)[0].lower() for name in files]
    duplicated = {stem for stem in stems if stems.count(stem) > 1}

    manifest = {}
    source_bytes = variant_bytes = 0
    variant_count = 0
    failed = []

    for index, name in enumerate(files, start=1):
        path = os.path.join(SRC_DIR, name)
        if free_bytes() < MIN_FREE_BYTES:
            print("Ruang disk menipis — berhenti.", file=sys.stderr)
            break

        try:
            image = Image.open(path)
            image.load()
        except Exception as error:  # noqa: BLE001
            failed.append({"file": name, "error": str(error)})
            continue

        width, height = image.size
        base = to_rgb(image) if image.mode not in ("RGBA",) else image.convert("RGB")
        stem = os.path.splitext(name)[0]
        ext = os.path.splitext(name)[1].lower()
        if stem.lower() in duplicated:
            stem = f"{stem}-{ext.lstrip('.')}"

        targets = [w for w in WIDTHS if w <= width]
        if not targets:
            targets = [width]

        variants = []
        for target in targets:
            target_height = max(1, round(height * target / width))
            resized = base.resize((target, target_height), Image.LANCZOS)
            webp_name = f"{stem}-{target}.webp"
            avif_name = f"{stem}-{target}.avif"
            webp_path = os.path.join(OUT_DIR, webp_name)
            avif_path = os.path.join(OUT_DIR, avif_name)

            resized.save(webp_path, "WEBP", quality=WEBP_QUALITY, method=5)
            avif_saved = True
            try:
                resized.save(avif_path, "AVIF", quality=AVIF_QUALITY, speed=AVIF_SPEED)
            except Exception:  # noqa: BLE001 - tanpa AVIF, WebP tetap dipakai
                avif_saved = False

            for candidate in (webp_path, avif_path):
                if os.path.isfile(candidate):
                    variant_bytes += os.path.getsize(candidate)
                    variant_count += 1

            variants.append(
                {
                    "w": target,
                    "h": target_height,
                    "webp": f"/assets/img/opt/{webp_name}",
                    **({"avif": f"/assets/img/opt/{avif_name}"} if avif_saved else {}),
                }
            )

        source_bytes += os.path.getsize(path)
        manifest[f"/assets/img/{name}"] = {
            "width": width,
            "height": height,
            "source": ext,
            "variants": variants,
        }

        if index % 10 == 0 or index == len(files):
            print(f"  {index}/{len(files)} — {name}")

    with open(MANIFEST, "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, ensure_ascii=False, indent=0)

    print("")
    print(f"Gambar sumber     : {len(manifest)} berkas, {source_bytes / 1024 / 1024:.1f} MB")
    print(f"Varian dibuat     : {variant_count} berkas, {variant_bytes / 1024 / 1024:.1f} MB")
    print(f"Manifest          : {os.path.relpath(MANIFEST, ROOT)}")
    if failed:
        print(f"Gagal ({len(failed)}):")
        for item in failed:
            print(f"  ! {item['file']}: {item['error']}")


if __name__ == "__main__":
    main()
