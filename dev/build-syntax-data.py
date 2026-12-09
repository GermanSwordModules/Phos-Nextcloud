#!/usr/bin/env python3
"""Macula syntax trees (desktop BVC data/syntax-{grc,hbo}.tsv.gz, CC BY 4.0, Clear Bible / Biblica)
→ build/syntax-data/<Book>.<chapter>.json.gz, one small file per chapter, packed by
dev/build-data-pack.py into the data pack an admin downloads on demand (DataPackService.php).

    python3 -I dev/build-syntax-data.py [path/to/BVC]

The desktop loads the same TSVs into a 100 MB SQLite file (unit_syntaxdb.pas); the server only
ever needs one verse, so per-chapter files are enough and need no database. Each file:

    {"lang": "grc"|"hbo",
     "verses": {"16": ["g4711", …]},                  sentence ids touching that verse
     "sentences": {"g4711": {"first": osis, "last": osis, "tree": {…}, "words": [{t,a,l,s,m,g,o,p,r,c}]}}}

Word keys as in SyntaxVerseJson: t surface, a after, l lemma, s Strong's, m morph (OSHB with its
"H" prefix), g gloss, o verse osis, p pos, r role, c clause. A sentence that spans a chapter
boundary is stored in both chapters.
"""
import gzip, json, os, sys
from collections import defaultdict

BVC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.expanduser('~'), 'tmp/Projekte/BVC')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build', 'syntax-data')


def chapter_of(osis):
    b, c, _ = osis.split('.')
    return f'{b}.{c}'


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.json.gz'):
            os.remove(os.path.join(OUT, f))
    chapters = defaultdict(lambda: {'verses': defaultdict(list), 'sentences': {}})
    for lang, prefix in (('grc', 'g'), ('hbo', 'h')):
        sentences = {}
        with gzip.open(os.path.join(BVC, 'data', f'syntax-{lang}.tsv.gz'), 'rt', encoding='utf-8') as fh:
            for line in fh:
                f = line.rstrip('\n').split('\t')
                if f[0] == 'S' and len(f) >= 5:
                    sentences[prefix + f[1]] = {'first': f[2], 'last': f[3], 'tree': json.loads(f[4]), 'words': []}
                elif f[0] == 'W' and len(f) >= 13:
                    # W sid widx osis pos clause role surface after lemma strong morph gloss
                    morph = f[11]
                    if lang == 'hbo' and morph:
                        morph = 'H' + morph
                    sentences[prefix + f[1]]['words'].append({
                        't': f[7], 'a': f[8], 'l': f[9], 's': f[10], 'm': morph, 'g': f[12],
                        'o': f[3], 'p': int(f[4] or 0), 'r': f[6], 'c': int(f[5] or 0),
                    })
        for sid, s in sentences.items():
            for osis in dict.fromkeys(w['o'] for w in s['words']):
                ch = chapters[chapter_of(osis)]
                ch['lang'] = lang
                ch['sentences'][sid] = s
                v = osis.split('.')[2]
                if sid not in ch['verses'][v]:
                    ch['verses'][v].append(sid)
    total = 0
    for key, ch in chapters.items():
        path = os.path.join(OUT, key + '.json.gz')
        data = json.dumps(ch, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        with open(path, 'wb') as out:
            out.write(gzip.compress(data, 9, mtime=0))
        total += os.path.getsize(path)
    print(f'{len(chapters)} chapters, {total / 1e6:.1f} MB in {OUT}')


main()
