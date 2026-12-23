#!/usr/bin/env python3
"""Exports the remaining Play Store datasets from NayaGramPlatform/QalbeSalim
into /tmp/qs-web/public/data/ without touching or breaking the existing 10 JSON bundles.
Zero mock data, zero placeholders, honest editorial review status preserved.
"""
import hashlib
import importlib.util
import json
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
APP_ROOT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/qs-app'
OUT_DIR = sys.argv[2] if len(sys.argv) > 2 else '/tmp/qs-web/public/data'

# Reuse the proven Dart parser from export_qalbe_data.py safely by loading only helper functions
spec_src = open(os.path.join(SCRIPT_DIR, 'export_qalbe_data.py'), encoding='utf-8').read()
# Execute only up to the first write_json call to grab helpers cleanly
cut = spec_src.find("# 1. Surahs")
if cut == -1:
    cut = spec_src.find("write_json('surahs.json'")
    # backtrack to line start
    cut = spec_src.rfind('\n', 0, cut)
ns = {'__name__': 'dart_helpers', 'sys': sys}
old_argv = sys.argv
sys.argv = ['export_qalbe_data.py', APP_ROOT, OUT_DIR]
try:
    exec(compile(spec_src[:cut], 'export_qalbe_data.py', 'exec'), ns)
finally:
    sys.argv = old_argv

extract_const_list = ns['extract_const_list']
write_json = ns['write_json']

def safe_extract(filename, varname):
    try:
        return extract_const_list(filename, varname)
    except Exception as e:
        print(f'WARN: failed {filename}:{varname}: {e}')
        return []

def clean_val(v):
    if isinstance(v, list):
        return [clean_val(x) for x in v]
    if isinstance(v, dict):
        return {k: clean_val(val) for k, val in v.items() if not k.startswith('_')}
    return v

# 1. Noorani Qaida
noorani = {
    'letters': clean_val(safe_extract('noorani_qaida_data.dart', 'kQaidaLetters')),
    'makharij': clean_val(safe_extract('noorani_qaida_data.dart', 'kSeventeenMakharij')),
    'harakat': clean_val(safe_extract('noorani_qaida_data.dart', 'kHarakatLessons')),
    'murakkabat': clean_val(safe_extract('noorani_qaida_data.dart', 'kMurakkabatMaddLessons')),
    'tajweed': clean_val(safe_extract('noorani_qaida_data.dart', 'kTajweedPracticeLessons')),
}
write_json('noorani_qaida.json', noorani)

# 2. Daily Sunnah Amal
daily_sunnah = clean_val(safe_extract('daily_sunnah_amal_data.dart', 'kDailySunnahRoutine'))
write_json('daily_sunnah.json', daily_sunnah)

# 3. Azan Library (Muezzin voices, mosques & metadata)
azan_lib = clean_val(safe_extract('azan_library.dart', 'kAuthenticAzanLibrary'))
write_json('azan_library.json', azan_lib)

# 4. Islamic Baby Names (base + extended + forbidden rules)
baby_base = clean_val(safe_extract('family_sunnah_library.dart', 'kIslamicBabyNames'))
baby_ext = clean_val(safe_extract('baby_names_extended_data.dart', 'kExtendedIslamicBabyNames'))
forbidden = clean_val(safe_extract('baby_names_extended_data.dart', 'kForbiddenNamingRules'))
seen = set()
merged_names = []
for n in baby_base + baby_ext:
    if not isinstance(n, dict):
        continue
    key = (n.get('bnName', '').strip(), n.get('gender', '').strip())
    if not key[0] or key in seen:
        continue
    seen.add(key)
    merged_names.append(n)
write_json('baby_names.json', {'names': merged_names, 'forbiddenRules': forbidden})

# 5. Family Sunnah Library
family_sunnah = {
    'namingRules': clean_val(safe_extract('family_sunnah_library.dart', 'kNamingRules')),
    'preBirth': clean_val(safe_extract('family_sunnah_library.dart', 'kPreBirthGuide')),
    'postBirth': clean_val(safe_extract('family_sunnah_library.dart', 'kPostBirthGuide')),
    'marital': clean_val(safe_extract('family_sunnah_library.dart', 'kMaritalIntimacyGuide')),
}
write_json('family_sunnah.json', family_sunnah)

# 6. Four Madhhab Guide
madhhab_topics = clean_val(safe_extract('madhhab_library.dart', 'kMadhhabRulingTopics'))
write_json('madhhab_guide.json', {
    'categories': clean_val(safe_extract('madhhab_library.dart', 'kMadhhabCategories')),
    'topics': madhhab_topics,
})

# 7. Shirk & Bid'ah Awareness
shirk_bidah = clean_val(safe_extract('shirk_bidah_data.dart', 'kShirkBidahTopics'))
write_json('shirk_bidah.json', shirk_bidah)

# 8. Akhirat Khutbah
khutbah = clean_val(safe_extract('akhirat_khutbah_data.dart', 'kAkhiratKhutbahs'))
write_json('akhirat_khutbah.json', khutbah)

# Update manifest counts & hash cleanly
manifest_path = os.path.join(OUT_DIR, 'manifest.json')
with open(manifest_path, encoding='utf-8') as f:
    manifest = json.load(f)

manifest['counts'].update({
    'nooraniLetters': len(noorani['letters']),
    'makharij': len(noorani['makharij']),
    'dailySunnah': len(daily_sunnah),
    'azanTracks': len(azan_lib),
    'babyNames': len(merged_names),
    'familySunnah': sum(len(v) for v in family_sunnah.values()),
    'madhhabTopics': len(madhhab_topics),
    'shirkBidah': len(shirk_bidah),
    'akhiratKhutbah': len(khutbah),
})
digest_src = json.dumps(manifest['counts'], sort_keys=True).encode('utf-8')
manifest['countsHash'] = hashlib.sha256(digest_src).hexdigest()[:16].upper()
write_json('manifest.json', manifest)

print('Extra Play Store datasets exported:', json.dumps({
    'nooraniLetters': len(noorani['letters']),
    'makharij': len(noorani['makharij']),
    'dailySunnah': len(daily_sunnah),
    'azanTracks': len(azan_lib),
    'babyNames': len(merged_names),
    'familySunnah': sum(len(v) for v in family_sunnah.values()),
    'madhhabTopics': len(madhhab_topics),
    'shirkBidah': len(shirk_bidah),
    'akhiratKhutbah': len(khutbah),
}, ensure_ascii=False))
