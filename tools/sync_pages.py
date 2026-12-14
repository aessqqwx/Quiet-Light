"""Copy Quiet Light's public files to the existing GitHub Pages source directory."""
from argparse import ArgumentParser
from base64 import b64encode
from hashlib import sha256
from html.parser import HTMLParser
import json
import re
from pathlib import Path
from shutil import copyfile

from pack_camera import SEQUENCES, STILLS, frame_name, validate_sequence

ROOT = Path(__file__).resolve().parents[1]
PAGES = ROOT / "docs"
FILES = (
    "assets/lilac.webp",
    "assets/vendor/lenis.js",
    "assets/vendor/LICENSE-lenis.txt",
    "assets/vendor/gsap.min.js",
    "assets/vendor/ScrollTrigger.min.js",
    "assets/vendor/LICENSE-gsap.txt",
    "assets/fonts/cormorant-italic.woff2",
    "assets/fonts/Cormorant-OFL.txt",
    "motion.js",
    "series.js",
    "series.css",
    "island.js",
    "island.css",
    "assets/island/lamp.webp",
    "assets/island/ground.webp",
    "assets/island/stone.webp",
    "assets/island/fern.webp",
    "archive-motion.js",
    "archive-motion.css",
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
    "camera.js",
    "camera-parts.js",
    "live-view.js",
    "assets/camera-sequence/groups.webp",
    "camera.css",
    "colophon.css",
    "vortex.js",
    "glass.js",
    "script.js",
    "assets/photo-manifest.json",
    ".nojekyll",
)


class ScriptPolicyCheck(HTMLParser):
    """Fail the build if a changed inline script no longer matches CSP."""
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.policy = ""
        self.inline = None
        self.hashes = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy":
            self.policy = attrs.get("content", "")
        elif tag == "script":
            if not self.policy:
                raise SystemExit("Content Security Policy must precede scripts")
            self.inline = [] if "src" not in attrs else None

    def handle_data(self, data):
        if self.inline is not None:
            self.inline.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.inline is not None:
            content = "".join(self.inline)
            if content.strip():
                self.hashes.add("'sha256-" + b64encode(sha256(content.encode()).digest()).decode() + "'")
            self.inline = None


def validate_policy():
    check = ScriptPolicyCheck()
    check.feed((ROOT / "index.html").read_text(encoding="utf-8"))
    parts = {p.split()[0]: p.split()[1:] for p in check.policy.split(";") if p.strip()}
    expected = {"'self'", *check.hashes}
    if set(parts.get("script-src", [])) != expected:
        raise SystemExit("CSP script-src does not match inline scripts; update SHA-256 hashes before publishing")


def published_paths():
    yield from map(Path, FILES)
    camera = Path("assets/camera-sequence")
    for frame in STILLS:
        yield camera / frame_name(frame)
    for name in SEQUENCES:
        for size in ["", "-sm"]:
            relative = camera / f"{name}{size}.zip"
            check_safe_path(ROOT, relative)
            validate_sequence(ROOT / relative, SEQUENCES[name])
            yield relative
    manifest = json.loads((ROOT / "assets/photo-manifest.json").read_text(encoding="utf-8"))
    # Only images explicitly listed in the manifest may enter the artifact.
    for name in sorted({variant["file"] for photo in manifest for variant in photo["variants"]}):
        if not re.fullmatch(r"[a-zA-Z0-9_-]+\.webp", name):
            raise SystemExit("Invalid photo filename in public manifest")
        yield Path("assets/photos") / name
    yield Path("assets/photos/README.md")


def check_safe_path(base, relative):
    current = base
    for name in relative.parts:
        current = current / name
        if current.is_symlink():
            raise SystemExit(f"Refusing to publish a symbolic link: {relative}")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Only report missing or outdated files")
    args = parser.parse_args()
    validate_policy()
    expected = set(published_paths())
    if PAGES.is_symlink():
        raise SystemExit("Refusing to publish into a symlinked output directory")
    changed = 0
    for relative in sorted(expected):
        check_safe_path(ROOT, relative)
        check_safe_path(PAGES, relative)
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
    if args.check:
        for output in sorted(PAGES.rglob("*")):
            if (output.is_file() or output.is_symlink()) and output.relative_to(PAGES) not in expected:
                print(f"Unexpected public file: {output.relative_to(PAGES)}")
                changed += 1
        if changed:
            raise SystemExit(1)
    print("GitHub Pages files in sync")


if __name__ == "__main__":
    main()
