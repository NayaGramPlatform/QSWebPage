/**
 * Safe read-only store over the exported authentic Qalbe Salim JSON corpus.
 */
import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_COLLECTIONS = Object.freeze([
  'manifest',
  'surahs',
  'quran_hadith',
  'asmaul_husna',
  'stories',
  'akhirah',
  'articles',
  'munajat',
  'quiz',
  'sources',
  'noorani_qaida',
  'daily_sunnah',
  'azan_library',
  'baby_names',
  'family_sunnah',
  'madhhab_guide',
  'shirk_bidah',
  'akhirat_khutbah',
]);

export class ContentStore {
  constructor(dataDir) {
    this.baseDir = path.resolve(dataDir);
    this.cache = new Map();
    this._loadAll();
  }

  _loadJson(name) {
    const target = path.resolve(this.baseDir, `${name}.json`);
    if (!target.startsWith(this.baseDir + path.sep)) {
      throw new Error('CONTENT_PATH_OUT_OF_BOUNDS');
    }
    if (!fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, 'utf8'));
  }

  _loadAll() {
    for (const name of ALLOWED_COLLECTIONS) {
      const data = this._loadJson(name);
      if (data !== null) this.cache.set(name, data);
    }
  }

  getCollection(name) {
    if (!ALLOWED_COLLECTIONS.includes(name)) return null;
    return this.cache.get(name) ?? null;
  }

  getManifest() {
    return this.cache.get('manifest') ?? { app: 'Qalbe Salim', counts: {} };
  }

  getDailySelection(date = new Date()) {
    const daySeed = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);
    const qh = this.cache.get('quran_hadith') || {};
    const asma = this.cache.get('asmaul_husna') || [];
    const munajat = this.cache.get('munajat') || [];
    const stories = this.cache.get('stories') || [];
    const pick = (arr) => (Array.isArray(arr) && arr.length ? arr[daySeed % arr.length] : null);
    return {
      dateUtc: date.toISOString().slice(0, 10),
      ayat: pick(qh.quranAyats),
      hadith: pick(qh.sahihHadiths),
      allahName: pick(asma),
      dua: pick(munajat) || pick(qh.essentialDuas),
      story: pick(stories),
    };
  }

  search(rawQuery, limit = 25) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
    const hits = [];

    const tryPush = (type, id, title, snippet, ref) => {
      if (hits.length >= safeLimit) return;
      const hay = `${title || ''} ${snippet || ''} ${ref || ''}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          type,
          id: String(id || ''),
          title: String(title || '').slice(0, 120),
          snippet: String(snippet || '').slice(0, 180),
          ref: String(ref || '').slice(0, 80),
        });
      }
    };

    const qh = this.cache.get('quran_hadith') || {};
    for (const a of qh.quranAyats || []) {
      tryPush('ayat', a.id, a.surah, a.meaningBn, a.category);
    }
    for (const h of qh.sahihHadiths || []) {
      tryPush('hadith', h.id, h.titleBn, h.textBn, h.source);
    }
    for (const s of this.cache.get('surahs') || []) {
      tryPush('surah', s.number, `${s.number}. ${s.nameBn} (${s.nameEn})`, s.fazilatBn, s.nameAr);
    }
    for (const st of this.cache.get('stories') || []) {
      tryPush('story', st.id, st.titleBn, st.subtitleBn, st.sourceBn);
    }
    const ak = this.cache.get('akhirah') || {};
    for (const ch of ak.journey || []) {
      tryPush('akhirah', ch.id, ch.titleBn, ch.subtitleBn, ch.referenceBook);
    }
    for (const ch of ak.encyclopedia || []) {
      tryPush('akhirah', ch.id, ch.titleBn, ch.shortSummaryBn, ch.categoryLabelBn);
    }
    const ar = this.cache.get('articles') || {};
    for (const art of ar.items || []) {
      tryPush('article', art.id, art.titleBn, art.subtitleBn, art.quranSurahRef);
    }
    for (const d of this.cache.get('munajat') || []) {
      tryPush('dua', d.id, d.titleBn, d.meaningBn, d.referenceBn);
    }
    for (const n of this.cache.get('asmaul_husna') || []) {
      tryPush('asma', n.number, `${n.bnName} (${n.arabic})`, n.meaningBn, `#${n.number}`);
    }
    return hits;
  }
}
