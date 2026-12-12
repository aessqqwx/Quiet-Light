"""Copy Quiet Light's public files to the existing GitHub Pages source directory."""
from argparse import ArgumentParser
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
PAGES = ROOT / "docs"
FILES = (
    "assets/lilac.webp",
    "assets/vendor/lenis.js",
    "assets/vendor/LICENSE-lenis.txt",
    "assets/fonts/cormorant-italic.woff2",
    "assets/fonts/Cormorant-OFL.txt",
    "motion.js",
    "assets/vendor/three.module.min.js",
    "assets/vendor/LICENSE-three.txt",
    "assets/fonts/inter.woff2",
    "assets/fonts/instrument-serif-italic.woff2",
    "assets/fonts/Inter-OFL.txt",
    "assets/fonts/Instrument-Serif-OFL.txt",
    "assets/favicon.svg",
    "index.html",
    "styles.css",
    "ui.js",
    "opening.js",
    "atmosphere.js",
    "carousel.js",
    "vortex.js",
    "glass.js",
    "script.js",
    "assets/photo-manifest.json",
    ".nojekyll",
)


def published_paths():
    yield from map(Path, FILES)
    photos = ROOT / "assets" / "photos"
    for photo in sorted(photos.glob("*.webp")):
        yield photo.relative_to(ROOT)
    yield Path("assets/photos/README.md")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Only report missing or outdated files")
    args = parser.parse_args()
    changed = 0
    for relative in published_paths():
        original, output = ROOT / relative, PAGES / relative
        if not original.is_file():
            raise SystemExit(f"Missing source file {relative}")
        if output.is_file() and original.read_bytes() == output.read_bytes():
            continue
        changed += 1
        if args.check:
            print(f"Out of date: {relative}")
        else:
            output.parent.mkdir(exist_ok=True, parents=True)
            copyfile(original, output)
    if args.check and changed:
        raise SystemExit(1)
    print("GitHub Pages files in sync")


if __name__ == "__main__":
    main()
