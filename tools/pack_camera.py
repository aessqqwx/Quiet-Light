"""Pack full-size and mobile frames for the scroll scene with Python's stdlib."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED

SCENE = Path(__file__).resolve().parents[1] / "assets" / "camera-sequence"
SEQUENCES = {"assembly": range(73), "exploded": range(73, 222), "finder": range(222, 331)}
STILLS = (23, 72, 142, 171, 221, 288)


def frame_name(i):
    return f"{i:03}.webp"


def validate_sequence(path, frames):
    # The browser slices the uncompressed payload of each local ZIP entry.
    # Require exactly the expected entries in playback order, no descriptors.
    with ZipFile(path) as archive:
        if archive.namelist() != list(map(frame_name, frames)):
            raise ValueError(f"{path}: unexpected camera frames")
        offset = 0
        for info in archive.infolist():
            if (info.compress_type != ZIP_STORED or info.flag_bits != 0
                    or info.header_offset != offset or info.extra):
                raise ValueError(f"{path}: use tools/pack_camera.py to pack frames")
            data = archive.read(info)
            if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
                raise ValueError(f"{path}: invalid frame {info.filename}")
            offset += 30 + len(info.filename) + info.file_size


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('full', type=Path, help='Folder with 000.webp through 330.webp')
    parser.add_argument('small', type=Path, help='Corresponding smaller images')
    args = parser.parse_args()
    SCENE.mkdir(exist_ok=True)
    for folder, suffix in [(args.full, ''), (args.small, '-sm')]:
        for name, frames in SEQUENCES.items():
            dest = SCENE / f"{name}{suffix}.zip"
            with ZipFile(dest, 'w') as archive:
                for i in frames:
                    key = frame_name(i)
                    archive.writestr(ZipInfo(key), (folder / key).read_bytes())
            validate_sequence(dest, frames)
    for key in map(frame_name, STILLS):
        (SCENE / key).write_bytes((args.full / key).read_bytes())


if __name__ == "__main__":
    main()
