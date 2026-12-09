#!/usr/bin/env python3
"""Swedish and Swahili translations of the phos app → l10n/{sv,sw}.{json,js}, automatically.

    python3 -I dev/l10n_auto.py [sv sw]        (after dev/l10n_de.py)

The strings are those of the German table (l10n/de.json = every t()/n() string in src/).
Already translated strings stay as they are in dev/l10n/<lang>.json (reviewable, hand edits
win). Missing ones come first from the desktop's translations.csv (same English text), then
from a local Ollama model (PHOS_L10N_MODEL, default gemma3:27b; OLLAMA_URL), with the German
text as context; a translation whose {placeholders} differ from the source is dropped and
Nextcloud shows the English text.
"""
import csv, json, os, re, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DESKTOP = os.environ.get('PHOS_DESKTOP', os.path.join(ROOT, '..', 'BVC', 'translations.csv'))
MODEL = os.environ.get('PHOS_L10N_MODEL', 'gemma3:27b')
OLLAMA = os.environ.get('OLLAMA_URL', 'http://localhost:11434')
NAMES = {'sv': 'Swedish', 'sw': 'Swahili'}
COL = {'sv': 3, 'sw': 4}
PLURAL = {'sv': 'nplurals=2; plural=(n != 1);', 'sw': 'nplurals=2; plural=(n != 1);'}
PH = re.compile(r'\{[a-zA-Z_]+\}|%n')


def placeholders(s):
    return sorted(PH.findall(s))


def desktop(lang):
    out = {}
    try:
        with open(DESKTOP, encoding='utf-8') as f:
            for r in csv.reader(f, delimiter=';'):
                if len(r) > COL[lang] and r[2].strip() and r[COL[lang]].strip():
                    out.setdefault(r[2].strip(), r[COL[lang]].strip())
    except OSError:
        pass
    return out


def ask(lang, items):
    """items: [(id, english, german)] → {id: translation}"""
    lines = '\n'.join(json.dumps({'id': i, 'en': en, 'de': de}, ensure_ascii=False) for i, en, de in items)
    prompt = (
        f'Translate these user-interface strings of "Phos", a Bible study app for church workers and '
        f'Bible readers, from English into {NAMES[lang]}. The German version is given for context. '
        f'Use the informal address, short UI wording, and the usual Bible terms of {NAMES[lang]} '
        f'churches (book names, "verse", "chapter", "commentary", "lexicon"). Keep every placeholder '
        f'like {{module}} or %n exactly, keep symbols, quotes and "--". Keep names: Phos, Nextcloud, '
        f'Macula, SWORD, Strong, SBLG_th, OSHB, OpenStreetMap, Wikidata, SVG, PNG, PDF.\n'
        f'Answer with one JSON object mapping each id to its translation, nothing else.\n\n{lines}')
    body = json.dumps({'model': MODEL, 'prompt': prompt, 'stream': False, 'format': 'json',
                       'options': {'temperature': 0, 'num_ctx': 8192}}).encode()
    req = urllib.request.Request(OLLAMA + '/api/generate', data=body, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=900) as r:
        txt = json.loads(r.read())['response']
    try:
        got = json.loads(txt)
    except ValueError:
        return {}
    return {str(k): v for k, v in got.items() if isinstance(v, str)}


def main():
    langs = sys.argv[1:] or ['sv', 'sw']
    de = json.load(open(os.path.join(ROOT, 'l10n', 'de.json'), encoding='utf-8'))['translations']
    os.makedirs(os.path.join(ROOT, 'dev', 'l10n'), exist_ok=True)
    for lang in langs:
        path = os.path.join(ROOT, 'dev', 'l10n', f'{lang}.json')
        have = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
        dk = desktop(lang)
        # units to translate: plain strings, and both forms of a plural ("_one_::_many_")
        units = []
        for k, v in de.items():
            if isinstance(v, list):
                one, many = re.match(r'^_(.*)_::_(.*)_$', k, re.S).groups()
                units += [(k + '#0', one, v[0]), (k + '#1', many, v[1])]
            else:
                units.append((k, k, v))
        for uid, en, _ in units:
            if uid not in have and en in dk and placeholders(dk[en]) == placeholders(en):
                have[uid] = dk[en]
        todo = [u for u in units if u[0] not in have]
        print(f'{lang}: {len(units)} strings, {len(todo)} to translate with {MODEL}', flush=True)
        for i in range(0, len(todo), 25):
            batch = todo[i:i + 25]
            ids = {str(n): u for n, u in enumerate(batch)}
            try:
                got = ask(lang, [(n, u[1], u[2]) for n, u in ids.items()])
            except Exception as e:  # noqa: BLE001 - keep what we have, report
                print('  ollama:', e, flush=True)
                break
            for n, u in ids.items():
                t = (got.get(n) or '').strip()
                if t and placeholders(t) == placeholders(u[1]):
                    have[u[0]] = t
            json.dump({u[0]: have[u[0]] for u in units if u[0] in have}, open(path, 'w', encoding='utf-8'),
                      ensure_ascii=False, indent=1)
            print(f'  {min(i + 25, len(todo))}/{len(todo)}', flush=True)
        # drop strings no longer used; write Nextcloud's files
        keep = {u[0] for u in units}
        have = {k: v for k, v in have.items() if k in keep}
        json.dump(have, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        trans = {}
        for k, v in de.items():
            if isinstance(v, list):
                if k + '#0' in have and k + '#1' in have:
                    trans[k] = [have[k + '#0'], have[k + '#1']]
            elif k in have:
                trans[k] = have[k]
        with open(os.path.join(ROOT, 'l10n', f'{lang}.json'), 'w', encoding='utf-8') as f:
            f.write('{ "translations": ' + json.dumps(trans, ensure_ascii=False, indent=4) + ',"pluralForm" :"' + PLURAL[lang] + '"\n}\n')
        with open(os.path.join(ROOT, 'l10n', f'{lang}.js'), 'w', encoding='utf-8') as f:
            f.write('OC.L10N.register(\n    "phos",\n    ' + json.dumps(trans, ensure_ascii=False, indent=4).replace('\n', '\n    ') + ',\n"' + PLURAL[lang] + '");\n')
        print(f'{lang}: {len(trans)}/{len(de)} translated')


if __name__ == '__main__':
    main()
