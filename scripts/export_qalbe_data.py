#!/usr/bin/env python3
"""
Extracts REAL offline Islamic datasets directly from NayaGramPlatform/QalbeSalim
Dart const data files into clean JSON bundles for the Qalbe Salim Telegram Mini App & Bot.
Zero mock data, zero placeholders, honest editorial verification status preserved.
"""
import hashlib
import json
import os
import re
import sys

APP_ROOT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/qs-app'
OUT_DIR = sys.argv[2] if len(sys.argv) > 2 else '/tmp/qs-web/public/data'
DATA_DIR = os.path.join(APP_ROOT, 'lib', 'data')
os.makedirs(OUT_DIR, exist_ok=True)


def skip_ws_comments(s, i):
    n = len(s)
    while i < n:
        c = s[i]
        if c in ' \t\r\n':
            i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '/':
            while i < n and s[i] != '\n':
                i += 1
        elif c == '/' and i + 1 < n and s[i + 1] == '*':
            i += 2
            while i + 1 < n and not (s[i] == '*' and s[i + 1] == '/'):
                i += 1
            i += 2
        else:
            break
    return i


def parse_dart_string(s, i):
    n = len(s)
    raw = False
    if i < n and s[i] == 'r' and i + 1 < n and s[i + 1] in ("'", '"'):
        raw = True
        i += 1
    q = s[i]
    triple = s[i:i+3] == q * 3
    if triple:
        i += 3
        end_tok = q * 3
    else:
        i += 1
        end_tok = q
    out = []
    while i < n:
        if triple and s[i:i+3] == end_tok:
            i += 3
            break
        if not triple and s[i] == end_tok:
            i += 1
            break
        if not raw and s[i] == '\\' and i + 1 < n:
            nxt = s[i + 1]
            esc = {'n': '\n', 'r': '\r', 't': '\t', "'": "'", '"': '"', '\\': '\\', '$': '$'}
            out.append(esc.get(nxt, nxt))
            i += 2
        else:
            out.append(s[i])
            i += 1
    return ''.join(out), i


def parse_value(s, i):
    i = skip_ws_comments(s, i)
    n = len(s)
    if i >= n:
        return None, i
    c = s[i]
    # String literal (including adjacent concatenated Dart strings)
    if c in ("'", '"') or (c == 'r' and i + 1 < n and s[i + 1] in ("'", '"')):
        parts = []
        while i < n:
            i = skip_ws_comments(s, i)
            if i < n and (s[i] in ("'", '"') or (s[i] == 'r' and i + 1 < n and s[i + 1] in ("'", '"'))):
                val, i = parse_dart_string(s, i)
                parts.append(val)
            else:
                break
        return ''.join(parts), i
    # List literal (optionally prefixed with const)
    if s[i:i+5] == 'const' and i + 5 < n and not (s[i+5].isalnum() or s[i+5] == '_'):
        j = skip_ws_comments(s, i + 5)
        if j < n and s[j] in ('[', '{'):
            i = j
            c = s[i]
        else:
            i = j
            c = s[i] if i < n else ''
    if c == '[':
        i += 1
        arr = []
        while i < n:
            i = skip_ws_comments(s, i)
            if i >= n or s[i] == ']':
                i += 1
                break
            v, i = parse_value(s, i)
            arr.append(v)
            i = skip_ws_comments(s, i)
            if i < n and s[i] == ',':
                i += 1
        return arr, i
    # Typed list literal e.g. <String>[...]
    if c == '<':
        gt = s.find('>', i)
        if gt != -1:
            j = skip_ws_comments(s, gt + 1)
            if j < n and s[j] == '[':
                return parse_value(s, j)
    # Constructor call ClassName(...)
    m = re.match(r'[A-Za-z_][A-Za-z0-9_.]*', s[i:])
    if m:
        ident = m.group(0)
        j = skip_ws_comments(s, i + len(ident))
        if ident == 'true':
            return True, j
        if ident == 'false':
            return False, j
        if ident == 'null':
            return None, j
        if j < n and s[j] == '(':
            # Named-argument object
            j += 1
            obj = {'_type': ident}
            pos_idx = 0
            while j < n:
                j = skip_ws_comments(s, j)
                if j >= n or s[j] == ')':
                    j += 1
                    break
                km = re.match(r'([A-Za-z_][A-Za-z0-9_]*)\s*:', s[j:])
                if km:
                    key = km.group(1)
                    j = skip_ws_comments(s, j + km.end())
                    val, j = parse_value(s, j)
                    obj[key] = val
                else:
                    val, j = parse_value(s, j)
                    obj[f'_{pos_idx}'] = val
                    pos_idx += 1
                j = skip_ws_comments(s, j)
                if j < n and s[j] == ',':
                    j += 1
            return obj, j
        return ident, j
    # Number
    nm = re.match(r'-?\d+(?:\.\d+)?', s[i:])
    if nm:
        raw_num = nm.group(0)
        val = float(raw_num) if '.' in raw_num else int(raw_num)
        return val, i + len(raw_num)
    # Hex int
    hm = re.match(r'0x[0-9A-Fa-f]+', s[i:])
    if hm:
        return hm.group(0), i + len(hm.group(0))
    return None, i + 1


def extract_const_list(filename, var_name):
    path = os.path.join(DATA_DIR, filename)
    with open(path, 'r', encoding='utf-8') as f:
        text = f.read()
    m = re.search(rf'\b{re.escape(var_name)}\s*=\s*(?:const\s*)?(?:<[^>]+>\s*)?\[', text)
    if not m:
        raise RuntimeError(f'{var_name} not found in {filename}')
    start = text.index('[', m.start())
    items, _ = parse_value(text, start)
    # Clean _type unless useful
    def clean(x):
        if isinstance(x, list):
            return [clean(el) for el in x]
        if isinstance(x, dict):
            return {k: clean(v) for k, v in x.items() if k != '_type'}
        return x
    return clean(items)


def write_json(name, data):
    out_path = os.path.join(OUT_DIR, name)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    size_kb = os.path.getsize(out_path) / 1024
    print(f'  [OK] {name}: {size_kb:.1f} KB')
    return out_path


# Extract all authentic Qalbe Salim datasets
print('Exporting authentic Qalbe Salim offline datasets...')

# Find exact variable names inside offline_library.dart & akhirah_encyclopedia_data.dart
def find_lists(fn):
    with open(os.path.join(DATA_DIR, fn), encoding='utf-8') as f:
        txt = f.read()
    return re.findall(r'(?:const|final)\s+List<[^>]+>\s+(k[A-Za-z0-9_]+)\s*=', txt)

off_lists = find_lists('offline_library.dart')
akh_enc_lists = find_lists('akhirah_encyclopedia_data.dart')
print('  offline_library lists:', off_lists)
print('  akhirah_encyclopedia lists:', akh_enc_lists)

surahs = extract_const_list('surah_library.dart', 'kCompleteSurahs')
write_json('surahs.json', surahs)

quran_hadith = {}
for v in off_lists:
    key = v[1].lower() + v[2:]  # strip leading 'k'
    quran_hadith[key] = extract_const_list('offline_library.dart', v)
write_json('quran_hadith.json', quran_hadith)

asma = extract_const_list('asmaul_husna.dart', 'kAsmaulHusna')
write_json('asmaul_husna.json', asma)

stories = extract_const_list('islamic_stories_data.dart', 'kIslamicStories')
write_json('stories.json', stories)

akhirah_journey = extract_const_list('akhirah_journey_data.dart', 'kAkhirahJourneyChapters')
akhirah_enc = extract_const_list('akhirah_encyclopedia_data.dart', akh_enc_lists[0]) if akh_enc_lists else []
write_json('akhirah.json', {'journey': akhirah_journey, 'encyclopedia': akhirah_enc})

art_cats = extract_const_list('islamic_knowledge_data.dart', 'kKnowledgeCategories')
articles = extract_const_list('islamic_knowledge_data.dart', 'kIslamicKnowledgeArticles')
write_json('articles.json', {'categories': art_cats, 'items': articles})

munajat = extract_const_list('munajat_library.dart', 'kMunajatDuas')
write_json('munajat.json', munajat)

quiz_cats = extract_const_list('islamic_quiz_data.dart', 'kIslamicQuizCategories')
quiz_qs = extract_const_list('islamic_quiz_data.dart', 'kIslamicQuizQuestions')
# Keep icon fields as clean strings (already strings via ident parser)
write_json('quiz.json', {'categories': quiz_cats, 'questions': quiz_qs})

sources = extract_const_list('source_registry.dart', 'kQalbeSourceRegistry')
write_json('sources.json', sources)

# Read version from QalbeSalim/version.properties
ver_props = {}
vp_path = os.path.join(APP_ROOT, 'version.properties')
if os.path.exists(vp_path):
    with open(vp_path, encoding='utf-8') as f:
        for line in f:
            if '=' in line:
                k, v = line.strip().split('=', 1)
                ver_props[k] = v.strip('"')

counts = {
    'surahs': len(surahs),
    'quranAyats': len(quran_hadith.get('quranAyats', [])),
    'hadiths': len(quran_hadith.get('sahihHadiths', [])),
    'miracles': len(quran_hadith.get('quranMiracles', [])),
    'zikrs': len(quran_hadith.get('masnoonZikrs', [])),
    'duas': len(quran_hadith.get('essentialDuas', [])),
    'asmaulHusna': len(asma),
    'stories': len(stories),
    'akhirahJourney': len(akhirah_journey),
    'akhirahEncyclopedia': len(akhirah_enc),
    'articles': len(articles),
    'munajat': len(munajat),
    'quizQuestions': len(quiz_qs),
    'sources': len(sources),
}

digest_src = json.dumps(counts, sort_keys=True).encode('utf-8')
manifest = {
    'app': 'Qalbe Salim',
    'botHandle': '@QalbeSalimOfficialBot',
    'packageId': 'org.nayagram.qalbesalim',
    'sourceVersion': ver_props.get('VERSION_NAME', '3.4.44 QS'),
    'sourceBuildCode': int(ver_props.get('VERSION_CODE', '45')),
    'license': 'GNU GPL-3.0',
    'reviewPolicy': 'Honest editorial status preserved (zero premature scholarApproved stamps)',
    'privacyPolicy': 'Zero ads, zero trackers, offline-first Islamic knowledge companion',
    'playStoreUrl': 'https://play.google.com/store/apps/details?id=org.nayagram.qalbesalim',
    'telegramChannelUrl': 'https://t.me/QalbeSalimOfficial',
    'youtubeUrl': 'https://youtube.com/@qalbesalimofficial',
    'supportEmail': 'alorpoth.family@gmail.com',
    'counts': counts,
    'countsHash': hashlib.sha256(digest_src).hexdigest()[:16].upper(),
}
write_json('manifest.json', manifest)
print('Exported manifest:', json.dumps(counts, ensure_ascii=False))
