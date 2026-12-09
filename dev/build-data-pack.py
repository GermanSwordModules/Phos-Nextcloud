#!/usr/bin/env python3
"""Data pack for download on demand: build/phos-data-syntax-<n>.tar from build/syntax-data/
(dev/build-syntax-data.py). The app archive does not carry the 13.5 MB of Macula trees; an
admin downloads this pack when a feature needs it (DataPackService.php), or uploads it by hand.

    python3 -I dev/build-data-pack.py [n]

A plain (uncompressed) ustar archive -- its files are gzipped already -- with manifest.json
first, files sorted, mtime 0: the same input gives the same bytes, so the sha256 printed at the
end stays valid. Put it (and the size) into DataPackService::PACKS and upload the tar as the
asset of the GitHub release "data-syntax-<n>".
"""
import hashlib, io, json, os, sys, tarfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 1


def add(tar, name, data):
    ti = tarfile.TarInfo(name)
    ti.size, ti.mtime, ti.mode, ti.uid, ti.gid = len(data), 0, 0o644, 0, 0
    tar.addfile(ti, io.BytesIO(data))


def main():
    src = os.path.join(ROOT, 'build', 'syntax-data')
    files = sorted(f for f in os.listdir(src) if f.endswith('.json.gz'))
    out = os.path.join(ROOT, 'build', f'phos-data-syntax-{N}.tar')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    manifest = {'pack': 'syntax', 'version': N, 'files': len(files),
                'source': 'Macula Greek / Macula Hebrew (Clear Bible, Biblica), CC BY 4.0'}
    with tarfile.open(out, 'w', format=tarfile.USTAR_FORMAT) as tar:
        add(tar, 'manifest.json', json.dumps(manifest).encode())
        for f in files:
            with open(os.path.join(src, f), 'rb') as fh:
                add(tar, 'syntax/' + f, fh.read())
    h = hashlib.sha256()
    with open(out, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    print(out, os.path.getsize(out), h.hexdigest())


if __name__ == '__main__':
    main()
