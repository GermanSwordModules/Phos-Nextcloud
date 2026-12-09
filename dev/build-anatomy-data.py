#!/usr/bin/env python3
"""Places and persons of the Bible (desktop BVC data/: openbible.info Bible-Geocoding-Data and
BibleData by Brady Stephenson, both CC BY 4.0) → data/anatomy/ for the web's place and person
markers (src/anatomy/markers.js, desktop unit_geoplaces.pas / unit_persons.pas):

    core.json.gz         {places: {id: [type, modern name, "lon,lat", wikidata]},
                          persons: {id: [sex, tribe, notes, verse count]},
                          rel: {person: [[relationship, other person], …]},
                          geo: {osis: [place ids]}, pers: {osis: [[person id, "G76 H121"], …]}}
    names-<lang>.json.gz {places: {id: [label, …alt names]}, persons: {id: [label, …alt names]}}

    python3 -I dev/build-anatomy-data.py [path/to/BVC]
"""
import csv, gzip, json, os, sys
from collections import defaultdict

BVC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.expanduser('~'), 'tmp/Projekte/BVC')
DATA = os.path.join(BVC, 'data')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'anatomy')


def rows(name):
    with open(os.path.join(DATA, name), encoding='utf-8', newline='') as fh:
        yield from csv.DictReader(fh, delimiter='\t', quoting=csv.QUOTE_NONE)


def write(name, obj):
    data = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    with open(os.path.join(OUT, name), 'wb') as out:
        out.write(gzip.compress(data, 9, mtime=0))
    return os.path.getsize(os.path.join(OUT, name))


def main():
    os.makedirs(OUT, exist_ok=True)
    places = {r['place_id']: [r['types'], r['modern_name'], r['lonlat'], r['wikidata_qid']] for r in rows('geo-places.tsv')}
    persons = {r['person_id']: [r['sex'], r['tribe'], r['notes'], int(r['verse_count'] or 0)] for r in rows('persons.tsv')}
    rel = defaultdict(list)
    for r in rows('person-relationships.tsv'):
        rel[r['person_id']].append([r['relationship_type'], r['other_person_id']])
    geo = {r['osis_ref']: r['place_ids'].split(',') for r in rows('geo-verses.tsv') if r['place_ids']}
    pers = defaultdict(list)
    for r in rows('person-verses.tsv'):
        for pid in filter(None, r['person_ids'].split(',')):
            pers[r['osis_ref']].append([pid, ''])
    strongs = {(r['osis_ref'], r['person_id']): r['strongs'] for r in rows('person-verse-strongs.tsv')}
    for osis, lst in pers.items():
        for e in lst:
            e[1] = strongs.get((osis, e[0]), '')
    total = write('core.json.gz', {'places': places, 'persons': persons, 'rel': rel, 'geo': geo, 'pers': pers})
    for lang in ('de', 'en', 'sv', 'sw'):
        names = {}
        for kind, file in (('places', f'geo-names-{lang}.csv'), ('persons', f'person-names-{lang}.csv')):
            names[kind] = {r['place_id' if kind == 'places' else 'person_id']: [r['label'], *filter(None, (r['alt_labels'] or '').split('|'))]
                           for r in rows(file)}
        total += write(f'names-{lang}.json.gz', names)
    print(f'{len(places)} places, {len(persons)} persons, {total / 1e6:.2f} MB in {OUT}')


main()
