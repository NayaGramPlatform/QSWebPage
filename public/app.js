/**
 * Qalbe Salim Official Telegram Mini App (public/app.js)
 * - Strictly XSS-safe DOM construction (textContent only; zero innerHTML)
 * - Works standalone on GitHub Pages using real ./data/*.json corpus
 * - Enforces backend RBAC when connected to the Node.js API via Telegram initData HMAC-SHA256
 */

import { renderFeaturesHub } from './features.js';

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
  try {
    tg.ready();
    tg.expand();
  } catch {
    // ignore outside Telegram client
  }
}

const CITIES = [
  { id: 'dhaka', label: 'ঢাকা · বাংলাদেশ', lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka', utc: 6 },
  { id: 'rangpur', label: 'রংপুর · বাংলাদেশ', lat: 25.7439, lng: 89.2752, tz: 'Asia/Dhaka', utc: 6 },
  { id: 'chattogram', label: 'চট্টগ্রাম · বাংলাদেশ', lat: 22.3569, lng: 91.7832, tz: 'Asia/Dhaka', utc: 6 },
  { id: 'kolkata', label: 'কলকাতা · ভারত', lat: 22.5726, lng: 88.3639, tz: 'Asia/Kolkata', utc: 5.5 },
  { id: 'makkah', label: 'মক্কা · সৌদি আরব', lat: 21.3891, lng: 39.8579, tz: 'Asia/Riyadh', utc: 3 },
  { id: 'madinah', label: 'মদিনা · সৌদি আরব', lat: 24.5247, lng: 39.5692, tz: 'Asia/Riyadh', utc: 3 },
  { id: 'dubai', label: 'দুবাই · UAE', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai', utc: 4 },
  { id: 'kl', label: 'কুয়ালালামপুর · মালয়েশিয়া', lat: 3.139, lng: 101.6869, tz: 'Asia/Kuala_Lumpur', utc: 8 },
  { id: 'london', label: 'লন্ডন · যুক্তরাজ্য', lat: 51.5072, lng: -0.1276, tz: 'Europe/London', utc: 0 },
  { id: 'nyc', label: 'নিউ ইয়র্ক · USA', lat: 40.7128, lng: -74.006, tz: 'America/New_York', utc: -5 },
];

const POLICY_ITEMS = [
  {
    title: '১. তথ্যসূত্র ও যাচাইকরণ নীতি',
    body: 'কুরআনের আয়াত, সহীহ হাদিস, দোয়া ও ইসলামী জ্ঞান মূল প্রামাণ্য উৎস থেকে সংকলিত। যেসব অধ্যায়ে এখনো পূর্ণাঙ্গ আলেম রিভিউ সম্পন্ন হয়নি, সেগুলোকে স্পষ্টভাবে “সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ” হিসেবে দেখানো হয়।',
  },
  {
    title: '২. গোপনীয়তা ও শূন্য ট্র্যাকিং নীতি',
    body: 'ক্বালবে সালীম সম্পূর্ণ বিজ্ঞাপনমুক্ত ও ট্র্যাকারমুক্ত। কোনো ব্যক্তিগত তথ্য তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করা হয় না। তাসবিহ ও থিম পছন্দ কেবল আপনার ডিভাইসের localStorage-এ থাকে।',
  },
  {
    title: '৩. Bot Token ও অ্যাডমিন নিরাপত্তা নীতি',
    body: 'অফিসিয়াল @QalbeSalimOfficialBot-এর Bot Token এবং Owner/Supervisor ID কখনোই Frontend কোড বা সাধারণ ব্রাউজারে পাঠানো হয় না। সকল প্রশাসনিক অ্যাকশন কেবল Backend-এ HMAC-SHA256 যাচাইয়ের মাধ্যমে অনুমোদিত হয়।',
  },
  {
    title: '৪. তিন স্তরের ভূমিকা ও মালিকানা নীতি',
    body: 'Primary Owner ও Secondary Owner সমান পূর্ণ প্রশাসনিক ক্ষমতা রাখেন। Supervisor-দের ক্ষমতা সীমিত (পর্যালোচনা, পরিসংখ্যান ও সংশোধন ফ্ল্যাগ)। কোনো Supervisor নিজে Owner পদে উন্নীত হতে পারবেন না।',
  },
  {
    title: '৫. অডিট লগ ও জবাবদিহিতা',
    body: 'গুরুত্বপূর্ণ প্রতিটি প্রশাসনিক প্রচেষ্টা (অনুমোদিত ও প্রত্যাখ্যাত উভয়ই) তারিখ, সময়, ভূমিকা ও অ্যাকশনসহ Backend অডিট লগে সংরক্ষিত থাকে।',
  },
  {
    title: '৬. শিক্ষাগত ব্যবহার ও সতর্কবার্তা',
    body: 'এই প্ল্যাটফর্মটি শিক্ষা ও আত্মশুদ্ধির সহায়ক হিসেবে নির্মিত। এটি ফতোয়া বা বিশেষায়িত আলেমের ব্যক্তিগত দিকনির্দেশনার বিকল্প নয়।',
  },
  {
    title: '৭. শ্রদ্ধাশীল ও অহিংস উপস্থাপনা',
    body: 'সকল কনটেন্টে সৌজন্য, মতভিন্নতার প্রতি শ্রদ্ধা এবং শান্তিপূর্ণ ইসলামী দাওয়াহর ভাষা অনুসরণ করা হয়।',
  },
  {
    title: '৮. উন্মুক্ত উৎস (GNU GPL-3.0)',
    body: 'ক্বালবে সালীম একটি উন্মুক্ত উৎসের (Open-Source) উদ্যোগ, যা GNU GPL-3.0 লাইসেন্সের অধীনে প্রকাশিত।',
  },
  {
    title: '৯. সংশোধন ও যোগাযোগ নীতি',
    body: 'কোনো তথ্য, বানান বা সূত্রগত সংশোধনের প্রয়োজন হলে সরাসরি অফিসিয়াল ইমেইলে অথবা Telegram চ্যানেলে জানাতে পারেন।',
  },
];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toBn = (v) => String(v ?? '').replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

const state = {
  tab: 'home',
  quranSub: 'surahs',
  knowledgeSub: 'hadiths',
  storiesSub: 'stories',
  hubFeature: 'menu',
  apiStatusMsg: '',
  storyCategory: 'all',
  quizCat: 'all',
  quizIndex: 0,
  quizScore: 0,
  quizAnswered: null,
  cityId: localStorage.getItem('qs_city') || 'dhaka',
  tasbih: Number(localStorage.getItem('qs_tasbih') || '0') || 0,
  theme: localStorage.getItem('qs_theme') || (tg?.colorScheme === 'dark' ? 'dark' : 'light'),
  data: null,
  session: null, // populated ONLY by backend /api/auth/session
  adminOverview: null,
  adminAudit: [],
  adminDrafts: [],
  adminNotice: '',
  adminError: '',
  clockTimer: null,
};

// Safe DOM builder (zero innerHTML)
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style') node.setAttribute('style', String(v));
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    if (typeof c === 'string' || typeof c === 'number') {
      node.appendChild(document.createTextNode(String(c)));
    } else {
      node.appendChild(c);
    }
  }
  return node;
}

function createGeometricRosetteSvg(className) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('fill', 'none');
  g.setAttribute('stroke', '#ffffff');
  g.setAttribute('stroke-width', '2.2');
  for (let i = 0; i < 4; i++) {
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', '48');
    rect.setAttribute('y', '48');
    rect.setAttribute('width', '104');
    rect.setAttribute('height', '104');
    rect.setAttribute('transform', `rotate(${i * 22.5} 100 100)`);
    g.appendChild(rect);
  }
  const c1 = document.createElementNS(NS, 'circle');
  c1.setAttribute('cx', '100');
  c1.setAttribute('cy', '100');
  c1.setAttribute('r', '76');
  g.appendChild(c1);
  const c2 = document.createElementNS(NS, 'circle');
  c2.setAttribute('cx', '100');
  c2.setAttribute('cy', '100');
  c2.setAttribute('r', '34');
  g.appendChild(c2);
  svg.appendChild(g);
  return svg;
}

function applyTheme(next) {
  state.theme = next === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('qs_theme', state.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#051326' : '#0D47A1');
}

function getCity() {
  return CITIES.find((c) => c.id === state.cityId) || CITIES[0];
}

function getCityParts(now, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const out = {};
    for (const p of parts) {
      if (p.type !== 'literal') out[p.type] = Number(p.value);
    }
    if (out.hour === 24) out.hour = 0;
    return out;
  } catch {
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
    };
  }
}

// Client-side astronomical prayer times calculator (MWL 18/17°, Hanafi/Shafi standard Asr factor 1)
function calcPrayerTimes(city, dateObj) {
  const parts = getCityParts(dateObj, city.tz);
  const start = Date.UTC(parts.year, 0, 0);
  const today = Date.UTC(parts.year, parts.month - 1, parts.day);
  const doy = Math.floor((today - start) / 86400000);
  const deg = Math.PI / 180;
  const gamma = ((2 * Math.PI) / 365) * (doy - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const solarNoonMin = 720 - 4 * city.lng - eqTime + city.utc * 60;
  const hourAngleMin = (angleDeg) => {
    const lat = city.lat * deg;
    const cosH =
      (Math.sin(angleDeg * deg) - Math.sin(lat) * Math.sin(decl)) /
      (Math.cos(lat) * Math.cos(decl));
    if (cosH > 1) return 0;
    if (cosH < -1) return 720;
    return (Math.acos(cosH) / deg) * 4;
  };
  const asrAngleDeg = (Math.atan(1 / (1 + Math.tan(Math.abs(city.lat * deg - decl)))) / deg);
  const fmt = (mins) => {
    let m = Math.round(((mins % 1440) + 1440) % 1440);
    const h24 = Math.floor(m / 60);
    const mm = m % 60;
    const h12 = h24 % 12 || 12;
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    return `${toBn(h12)}:${toBn(String(mm).padStart(2, '0'))} ${suffix}`;
  };
  const raw = [
    { key: 'fajr', label: 'ফজর', min: solarNoonMin - hourAngleMin(-18) },
    { key: 'sunrise', label: 'সূর্যোদয়', min: solarNoonMin - hourAngleMin(-0.833) },
    { key: 'dhuhr', label: 'যোহর', min: solarNoonMin + 2 },
    { key: 'asr', label: 'আসর', min: solarNoonMin + hourAngleMin(asrAngleDeg) },
    { key: 'maghrib', label: 'মাগরিব', min: solarNoonMin + hourAngleMin(-0.833) },
    { key: 'isha', label: 'এশা', min: solarNoonMin + hourAngleMin(-17) },
  ];
  const nowMin = parts.hour * 60 + parts.minute;
  let nextKey = 'fajr';
  for (const p of raw) {
    if (p.key !== 'sunrise' && p.min > nowMin) {
      nextKey = p.key;
      break;
    }
  }
  return {
    items: raw.map((p) => ({ ...p, text: fmt(p.min), isNext: p.key === nextKey })),
    nowParts: parts,
  };
}

// Progressive night stars stage based on city local time (19:15 -> 22:25 -> 00:45 -> 02:30)
function computeStarCount(parts) {
  const m = parts.hour * 60 + parts.minute;
  if (m >= 19 * 60 + 15 && m < 22 * 60 + 25) return 8;
  if (m >= 22 * 60 + 25 || m < 45) return 15;
  if (m >= 45 && m < 2 * 60 + 30) return 22;
  if (m >= 2 * 60 + 30 && m < 5 * 60 + 10) return 28;
  return 0;
}

function buildStarsLayer(count) {
  const layer = el('div', { class: 'night-stars', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i++) {
    const left = ((i * 37 + 11) % 94) + 3;
    const top = ((i * 53 + 7) % 82) + 6;
    const size = (i % 3) + 2;
    const dur = (2.4 + (i % 5) * 0.65).toFixed(2);
    const delay = ((i % 7) * 0.42).toFixed(2);
    layer.appendChild(
      el('span', {
        class: 'star-dot',
        style: `left:${left}%;top:${top}%;width:${size}px;height:${size}px;--dur:${dur}s;--delay:${delay}s`,
      }),
    );
  }
  return layer;
}

function formatHijriDate(dateObj, tz) {
  try {
    return new Intl.DateTimeFormat('bn-BD-u-ca-islamic-umalqura', {
      timeZone: tz,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dateObj);
  } catch {
    return 'হিজরি তারিখ';
  }
}

function formatGregorianDate(dateObj, tz) {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: tz,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dateObj);
  } catch {
    return dateObj.toDateString();
  }
}

function formatClock(parts) {
  const h12 = parts.hour % 12 || 12;
  const suffix = parts.hour >= 12 ? 'PM' : 'AM';
  return `${toBn(String(h12).padStart(2, '0'))}:${toBn(String(parts.minute).padStart(2, '0'))}:${toBn(String(parts.second).padStart(2, '0'))} ${suffix}`;
}

function safeHref(url) {
  const s = String(url || '');
  return s.startsWith('https://') || s.startsWith('mailto:') ? s : '#';
}

// Modal helpers
function openReader(badge, title, bodyNodes) {
  document.getElementById('readerBadge').textContent = badge || 'ক্বালবে সালীম';
  document.getElementById('readerTitle').textContent = title || '';
  const body = document.getElementById('readerBody');
  body.replaceChildren(...(Array.isArray(bodyNodes) ? bodyNodes : [bodyNodes]));
  document.getElementById('readerModal').classList.remove('hidden');
}

function closeReader() {
  document.getElementById('readerModal').classList.add('hidden');
}

function openSearch() {
  document.getElementById('searchModal').classList.remove('hidden');
  const inp = document.getElementById('searchInput');
  inp.focus();
  renderSearchResults(inp.value);
}

function closeSearch() {
  document.getElementById('searchModal').classList.add('hidden');
}

function renderSearchResults(query) {
  const q = String(query || '').trim().toLowerCase();
  const wrap = document.getElementById('searchResults');
  wrap.replaceChildren();
  if (!state.data) return;
  if (!q) {
    wrap.appendChild(el('p', { class: 'card-sub', text: 'যেকোনো বাংলা, ইংরেজি বা আরবি শব্দ লিখে অনুসন্ধান করুন।' }));
    return;
  }
  const results = [];
  for (const s of state.data.surahs) {
    if (`${s.nameBn} ${s.nameEn} ${s.nameAr} ${s.fazilatBn}`.toLowerCase().includes(q)) {
      results.push({ type: 'সূরা', title: `${toBn(s.number)}. ${s.nameBn} (${s.nameAr})`, sub: s.typeBn, open: () => showSurah(s) });
    }
  }
  for (const a of state.data.quranHadith.quranAyats) {
    if (`${a.surah} ${a.meaningBn} ${a.lessonBn} ${a.arabic}`.toLowerCase().includes(q)) {
      results.push({ type: 'আয়াত', title: a.surah, sub: a.meaningBn, open: () => showAyat(a) });
    }
  }
  for (const h of state.data.quranHadith.sahihHadiths) {
    if (`${h.titleBn} ${h.textBn} ${h.source}`.toLowerCase().includes(q)) {
      results.push({ type: 'হাদিস', title: h.titleBn, sub: h.source, open: () => showHadith(h) });
    }
  }
  for (const st of state.data.stories) {
    if (`${st.titleBn} ${st.subtitleBn} ${st.bodyBn}`.toLowerCase().includes(q)) {
      results.push({ type: 'গল্প', title: st.titleBn, sub: st.categoryLabelBn, open: () => showStory(st) });
    }
  }
  for (const n of state.data.asma) {
    if (`${n.bnName} ${n.meaningBn} ${n.arabic}`.toLowerCase().includes(q)) {
      results.push({ type: 'আসমাউল হুসনা', title: `${toBn(n.number)}. ${n.bnName} (${n.arabic})`, sub: n.meaningBn, open: () => openReader('আসমাউল হুসনা', n.bnName, [el('div', { class: 'arabic-block', text: n.arabic }), el('p', { text: n.meaningBn })]) });
    }
  }
  const sliced = results.slice(0, 30);
  if (!sliced.length) {
    wrap.appendChild(el('p', { class: 'card-sub', text: 'কোনো ফলাফল পাওয়া যায়নি।' }));
    return;
  }
  for (const r of sliced) {
    wrap.appendChild(
      el('div', { class: 'item-card', onclick: () => { closeSearch(); r.open(); } }, [
        el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag', text: r.type })]),
        el('h3', { class: 'item-title', text: r.title }),
        el('p', { class: 'item-desc', text: (r.sub || '').slice(0, 120) }),
      ]),
    );
  }
}

// Item Readers
function showSurah(s) {
  const nodes = [
    el('p', { class: 'card-sub', text: `${s.typeBn || ''} · মোট আয়াত: ${toBn((s.ayahs || []).length)}` }),
  ];
  if (s.fazilatBn) nodes.push(el('div', { class: 'quote-box', text: `ফজিলত: ${s.fazilatBn}` }));
  if (s.showBismillah) {
    nodes.push(el('div', { class: 'arabic-block', text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' }));
  }
  for (const ay of s.ayahs || []) {
    nodes.push(
      el('div', { class: 'item-card', style: 'margin-bottom:10px;cursor:default' }, [
        el('span', { class: 'badge-tag', text: `আয়াত ${toBn(ay.number)}` }),
        el('div', { class: 'arabic-block', text: ay.arabic }),
        ay.pronunciationBn ? el('p', { class: 'item-desc', text: `উচ্চারণ: ${ay.pronunciationBn}` }) : null,
        el('p', { style: 'margin:6px 0 0;font-weight:700', text: ay.meaningBn }),
      ]),
    );
  }
  openReader(`সূরা ${toBn(s.number)}`, `${s.nameBn} · ${s.nameAr}`, nodes);
}

function showAyat(a) {
  openReader(a.category || 'নির্বাচিত আয়াত', a.surah, [
    el('div', { class: 'arabic-block', text: a.arabic }),
    a.pronunciation ? el('p', { class: 'card-sub', text: `উচ্চারণ: ${a.pronunciation}` }) : null,
    el('div', { class: 'quote-box', text: `অর্থ: ${a.meaningBn}` }),
    a.lessonBn ? el('p', { text: `শিক্ষা: ${a.lessonBn}` }) : null,
  ]);
}

function showHadith(h) {
  openReader('সহীহ হাদিস', h.titleBn, [
    h.arabic ? el('div', { class: 'arabic-block', text: h.arabic }) : null,
    el('div', { class: 'quote-box', text: h.textBn }),
    el('p', { class: 'card-sub', text: `সূত্র: ${h.source}` }),
    el('div', { class: 'honest-note', text: 'সূত্র সংকলিত · পূর্ণাঙ্গ আলেম রিভিউ প্রক্রিয়াধীন' }),
  ]);
}

function showStory(st) {
  const nodes = [
    el('p', { class: 'card-sub', text: st.subtitleBn || '' }),
  ];
  if (st.arabicQuote) {
    nodes.push(el('div', { class: 'arabic-block', text: st.arabicQuote }));
    if (st.arabicMeaningBn) nodes.push(el('p', { class: 'card-sub', text: st.arabicMeaningBn }));
  }
  for (const para of String(st.bodyBn || '').split('\n').filter((p) => p.trim())) {
    nodes.push(el('p', { text: para }));
  }
  if (st.lessonBn) nodes.push(el('div', { class: 'quote-box', text: `শিক্ষা: ${st.lessonBn}` }));
  if (st.sourceBn) nodes.push(el('p', { class: 'card-sub', text: `সূত্র: ${st.sourceBn}` }));
  openReader(st.categoryLabelBn || 'ইসলামী গল্প', st.titleBn, nodes);
}

function showArticle(ar) {
  const nodes = [
    el('div', { class: 'honest-note', text: 'সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ · মূল উৎস ভাষা: বাংলা' }),
    el('p', { class: 'card-sub', text: `${ar.eraBn || ''} · ${ar.locationBn || ''} · আনুমানিক পাঠ: ${toBn(ar.readMinutes || 5)} মিনিট` }),
    el('p', { text: ar.introductionBn || '' }),
  ];
  if (ar.historicalContextBn) nodes.push(el('div', { class: 'quote-box', text: ar.historicalContextBn }));
  for (const ch of ar.chapters || []) {
    nodes.push(el('h3', { class: 'modal-section-title', text: ch.titleBn || '' }));
    nodes.push(el('p', { text: ch.bodyBn || '' }));
  }
  if (ar.quranArabic) {
    nodes.push(el('h3', { class: 'modal-section-title', text: `কুরআনের দলিল (${ar.quranSurahRef || ''})` }));
    nodes.push(el('div', { class: 'arabic-block', text: ar.quranArabic }));
    nodes.push(el('p', { text: ar.quranTranslationBn || '' }));
  }
  if (ar.hadithTextBn) {
    nodes.push(el('h3', { class: 'modal-section-title', text: `হাদিসের দলিল (${ar.hadithBookRef || ''})` }));
    nodes.push(el('div', { class: 'quote-box', text: ar.hadithTextBn }));
  }
  if (ar.conclusionBn) {
    nodes.push(el('h3', { class: 'modal-section-title', text: 'উপসংহার' }));
    nodes.push(el('p', { text: ar.conclusionBn }));
  }
  openReader(ar.categoryLabelBn || 'জ্ঞানভান্ডার প্রবন্ধ', ar.titleBn, nodes);
}

function showEncyclopedia(en) {
  const nodes = [
    el('div', { class: 'honest-note', text: 'সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ · মূল উৎস ভাষা: বাংলা' }),
    el('p', { class: 'card-sub', text: `${en.subtitleBn || ''} · পাঠকাল: ${toBn(en.readMinutes || 5)} মিনিট` }),
    el('div', { class: 'quote-box', text: en.shortSummaryBn || '' }),
    el('p', { text: en.introductionBn || '' }),
  ];
  for (const sec of en.sections || []) {
    nodes.push(el('h3', { class: 'modal-section-title', text: sec.titleBn || '' }));
    nodes.push(el('p', { text: sec.bodyBn || '' }));
  }
  if (en.conclusionBn) {
    nodes.push(el('h3', { class: 'modal-section-title', text: 'সারসংক্ষেপ' }));
    nodes.push(el('p', { text: en.conclusionBn }));
  }
  openReader(en.categoryLabelBn || 'আখিরাত বিশ্বকোষ', en.titleBn, nodes);
}

function showJourney(j) {
  const nodes = [
    el('div', { class: 'honest-note', text: 'সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ' }),
    el('p', { text: j.introductionBn || '' }),
  ];
  if (j.quranArabic) {
    nodes.push(el('div', { class: 'arabic-block', text: j.quranArabic }));
    nodes.push(el('p', { class: 'card-sub', text: `${j.quranSurahRef || ''} — ${j.quranTranslationBn || ''}` }));
  }
  for (const sec of j.sections || []) {
    nodes.push(el('h3', { class: 'modal-section-title', text: sec.headingBn || '' }));
    nodes.push(el('p', { text: sec.contentBn || '' }));
  }
  if (j.duaArabic) {
    nodes.push(el('h3', { class: 'modal-section-title', text: 'সংশ্লিষ্ট দোয়া' }));
    nodes.push(el('div', { class: 'arabic-block', text: j.duaArabic }));
    nodes.push(el('p', { text: j.duaMeaningBn || '' }));
  }
  openReader('আখিরাতের সফর', j.titleBn, nodes);
}

// ===== RENDER TABS =====

function renderHome() {
  const city = getCity();
  const now = new Date();
  const prayer = calcPrayerTimes(city, now);
  const starsCount = computeStarCount(prayer.nowParts);
  const counts = state.data.manifest.counts;
  const daySeed = Math.floor(Date.now() / 86400000);
  const dailyAyat = state.data.quranHadith.quranAyats[daySeed % state.data.quranHadith.quranAyats.length];
  const dailyHadith = state.data.quranHadith.sahihHadiths[daySeed % state.data.quranHadith.sahihHadiths.length];

  const hero = el('section', { class: 'hero-salam' }, [
    createGeometricRosetteSvg('hero-rosette'),
    createGeometricRosetteSvg('hero-rosette-right'),
    starsCount > 0 ? buildStarsLayer(starsCount) : null,
    el('span', { class: 'hero-pill', text: starsCount > 0 ? '🌙 শান্ত রজনী · ইসলামের শান্তির সম্ভাষণ' : '✨ ইসলামের শান্তির সম্ভাষণ' }),
    el('h2', { class: 'hero-arabic', text: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ' }),
    el('p', { class: 'hero-bn', text: 'আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহি ওয়া বারাকাতুহু' }),
    el('p', {
      class: 'hero-sub',
      text: tg?.initDataUnsafe?.user?.first_name
        ? `স্বাগতম, ${tg.initDataUnsafe.user.first_name} — কুরআন, সহীহ হাদিস ও শান্তিপূর্ণ জ্ঞানের ভুবনে।`
        : 'কুরআন, সহীহ হাদিস, গল্প, আখিরাত, দোয়া ও নীতিমালার পূর্ণাঙ্গ অফিসিয়াল মিনি অ্যাপ।',
    }),
  ]);

  const clockEl = el('span', { class: 'clock-pill', id: 'liveClockText', text: formatClock(prayer.nowParts) });
  const citySel = el(
    'select',
    {
      class: 'country-select',
      'aria-label': 'শহর ও সময় অঞ্চল নির্বাচন',
      onchange: (e) => {
        state.cityId = e.target.value;
        localStorage.setItem('qs_city', state.cityId);
        renderCurrentTab();
      },
    },
    CITIES.map((c) => el('option', { value: c.id, selected: c.id === state.cityId, text: c.label })),
  );

  const prayerCard = el('section', { class: 'card' }, [
    el('div', { class: 'time-meta-row' }, [clockEl, citySel]),
    el('div', { class: 'date-line' }, [
      el('span', { text: formatGregorianDate(now, city.tz) }),
      el('span', { class: 'hijri-chip', text: formatHijriDate(now, city.tz) }),
    ]),
    el(
      'div',
      { class: 'prayer-grid' },
      prayer.items.map((p) =>
        el('div', { class: `prayer-tile ${p.isNext ? 'next' : ''}` }, [
          el('span', { class: 'prayer-name', text: p.label }),
          el('span', { class: 'prayer-time', text: p.text }),
        ]),
      ),
    ),
  ]);

  const dailyCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'আজকের নির্বাচিত আয়াত ও হাদিস' }),
      el('span', { class: 'badge-tag emerald', text: 'দৈনিক স্মরণ' }),
    ]),
    el('div', { class: 'arabic-block', text: dailyAyat.arabic }),
    el('p', { class: 'item-desc', style: 'margin-bottom:8px;color:var(--text);font-weight:700', text: `${dailyAyat.meaningBn} — (${dailyAyat.surah})` }),
    el('div', { class: 'quote-box', style: 'cursor:pointer', onclick: () => showHadith(dailyHadith) }, [
      el('strong', { text: `${dailyHadith.titleBn}: ` }),
      el('span', { text: dailyHadith.textBn }),
      el('div', { class: 'card-sub', style: 'margin-top:4px', text: `সূত্র: ${dailyHadith.source}` }),
    ]),
  ]);

  const tasbihVal = el('span', { class: 'tasbih-count', text: toBn(state.tasbih) });
  const tasbihCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'ডিজিটাল তাসবিহ' }),
      el('span', { class: 'badge-tag', text: 'সুবহানাল্লাহ · আলহামদুলিল্লাহ · আল্লাহু আকবার' }),
    ]),
    el('div', { class: 'tasbih-box' }, [
      tasbihVal,
      el('div', { style: 'display:flex;gap:8px' }, [
        el('button', {
          class: 'btn btn-primary',
          type: 'button',
          text: '+ ১ গণনা',
          onclick: () => {
            state.tasbih += 1;
            localStorage.setItem('qs_tasbih', String(state.tasbih));
            tasbihVal.textContent = toBn(state.tasbih);
            try { tg?.HapticFeedback?.impactOccurred('light'); } catch { /* noop */ }
          },
        }),
        el('button', {
          class: 'btn btn-soft',
          type: 'button',
          text: 'রিসেট',
          onclick: () => {
            state.tasbih = 0;
            localStorage.setItem('qs_tasbih', '0');
            tasbihVal.textContent = toBn(0);
          },
        }),
      ]),
    ]),
  ]);

  const quickHubBtn = el('button', { class: 'btn btn-primary', style: 'width:100%', type: 'button', text: '✨ সকল Play Store ফিচার খুলুন (আজান, কিবলা, যাকাত, নূরানী, সুন্নাহ, নাম ও কুইজ)', onclick: () => { state.hubFeature = 'menu'; switchTab('hub'); } });
  const statDefs = [
    { num: counts.surahs, label: 'পূর্ণাঙ্গ সূরা', tab: 'quran', sub: 'surahs' },
    { num: counts.quranAyats, label: 'নির্বাচিত আয়াত', tab: 'quran', sub: 'ayats' },
    { num: counts.hadiths, label: 'সহীহ হাদিস', tab: 'knowledge', sub: 'hadiths' },
    { num: counts.asmaulHusna, label: 'আসমাউল হুসনা', tab: 'quran', sub: 'asma' },
    { num: counts.stories, label: 'ইসলামী গল্প', tab: 'stories', sub: 'stories' },
    { num: counts.akhirahEncyclopedia, label: 'আখিরাত বিশ্বকোষ', tab: 'stories', sub: 'enc' },
    { num: counts.munajat, label: 'মুনাজাত ও দোয়া', tab: 'stories', sub: 'munajat' },
    { num: counts.quizQuestions, label: 'ইসলামী কুইজ', tab: 'stories', sub: 'quiz' },
  ];

  const statsCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'ক্বালবে সালীম জ্ঞানভান্ডার' }),
      el('span', { class: 'badge-tag', text: `v${state.data.manifest.sourceVersion}` }),
    ]),
    el(
      'div',
      { class: 'stats-grid' },
      statDefs.map((s) =>
        el(
          'div',
          {
            class: 'stat-tile',
            onclick: () => {
              if (s.tab === 'quran') state.quranSub = s.sub;
              if (s.tab === 'knowledge') state.knowledgeSub = s.sub;
              if (s.tab === 'stories') state.storiesSub = s.sub;
              switchTab(s.tab);
            },
          },
          [el('span', { class: 'stat-num', text: toBn(s.num) }), el('span', { class: 'stat-label', text: s.label })],
        ),
      ),
    ),
  ]);

  const footer = el('footer', { class: 'footer-card' }, [
    el('div', { text: '© ক্বালবে সালীম · @QalbeSalimOfficialBot · GNU GPL-3.0 উন্মুক্ত উৎস' }),
    el('div', { class: 'footer-links' }, [
      el('a', { class: 'link-btn', href: safeHref(state.data.manifest.playStoreUrl), target: '_blank', rel: 'noopener noreferrer', text: 'Play Store অ্যাপ' }),
      el('a', { class: 'link-btn', href: safeHref(state.data.manifest.telegramChannelUrl), target: '_blank', rel: 'noopener noreferrer', text: 'Telegram চ্যানেল' }),
      el('a', { class: 'link-btn', href: safeHref(state.data.manifest.youtubeUrl), target: '_blank', rel: 'noopener noreferrer', text: 'YouTube' }),
    ]),
  ]);

  return [hero, prayerCard, quickHubBtn, dailyCard, tasbihCard, statsCard, footer];
}

function renderQuran() {
  const subs = [
    { id: 'surahs', label: `সূরাসমূহ (${toBn(state.data.surahs.length)})` },
    { id: 'ayats', label: `নির্বাচিত আয়াত (${toBn(state.data.quranHadith.quranAyats.length)})` },
    { id: 'miracles', label: `মিরাকেল (${toBn(state.data.quranHadith.quranMiracles.length)})` },
    { id: 'zikrs', label: `জিকির (${toBn(state.data.quranHadith.masnoonZikrs.length)})` },
    { id: 'duas', label: `দোয়া (${toBn(state.data.quranHadith.essentialDuas.length)})` },
    { id: 'asma', label: `আসমাউল হুসনা (${toBn(state.data.asma.length)})` },
  ];
  const bar = el(
    'div',
    { class: 'seg-bar' },
    subs.map((s) =>
      el('button', {
        class: `seg-btn ${state.quranSub === s.id ? 'active' : ''}`,
        type: 'button',
        text: s.label,
        onclick: () => { state.quranSub = s.id; renderCurrentTab(); },
      }),
    ),
  );

  let content;
  if (state.quranSub === 'surahs') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.surahs.map((s) =>
        el('div', { class: 'item-card', onclick: () => showSurah(s) }, [
          el('div', { class: 'item-top' }, [
            el('span', { class: 'badge-tag', text: `সূরা ${toBn(s.number)} · ${s.typeBn || ''}` }),
            el('span', { style: 'font-family:var(--font-ar);font-size:1.25rem;color:var(--brand-royal)', text: s.nameAr }),
          ]),
          el('h3', { class: 'item-title', text: `${s.nameBn} (${s.nameEn})` }),
          el('p', { class: 'item-desc', text: s.fazilatBn || `মোট আয়াত: ${toBn((s.ayahs || []).length)}` }),
        ]),
      ),
    );
  } else if (state.quranSub === 'ayats') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.quranHadith.quranAyats.map((a) =>
        el('div', { class: 'item-card', onclick: () => showAyat(a) }, [
          el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag emerald', text: a.category || 'আয়াত' }), el('span', { class: 'card-sub', text: a.surah })]),
          el('div', { class: 'arabic-block', text: a.arabic }),
          el('p', { class: 'item-desc', style: 'color:var(--text)', text: a.meaningBn }),
        ]),
      ),
    );
  } else if (state.quranSub === 'miracles') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.quranHadith.quranMiracles.map((m) =>
        el('div', {
          class: 'item-card',
          onclick: () => openReader('কুরআনের নিদর্শন', m.titleBn, [
            el('p', { class: 'card-sub', text: m.surahRef }),
            el('div', { class: 'arabic-block', text: m.arabic }),
            el('div', { class: 'quote-box', text: m.meaningBn }),
            m.reflectionBn ? el('p', { text: m.reflectionBn }) : null,
            m.scienceNoteBn ? el('p', { class: 'card-sub', text: `বিজ্ঞান পর্যবেক্ষণ: ${m.scienceNoteBn}` }) : null,
          ]),
        }, [
          el('span', { class: 'badge-tag violet', text: m.surahRef }),
          el('h3', { class: 'item-title', style: 'margin-top:6px', text: m.titleBn }),
          el('p', { class: 'item-desc', text: m.meaningBn }),
        ]),
      ),
    );
  } else if (state.quranSub === 'zikrs') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.quranHadith.masnoonZikrs.map((z) =>
        el('div', { class: 'item-card', style: 'cursor:default' }, [
          el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag', text: z.period }), el('span', { class: 'badge-tag emerald', text: `লক্ষ্য: ${toBn(z.targetCount)} বার` })]),
          el('h3', { class: 'item-title', text: z.titleBn }),
          el('div', { class: 'arabic-block', text: z.arabic }),
          el('p', { class: 'item-desc', text: z.meaningBn }),
          z.virtueBn ? el('div', { class: 'quote-box', text: `ফজিলত: ${z.virtueBn}` }) : null,
        ]),
      ),
    );
  } else if (state.quranSub === 'duas') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.quranHadith.essentialDuas.map((d) =>
        el('div', { class: 'item-card', style: 'cursor:default' }, [
          el('span', { class: 'badge-tag emerald', text: d.categoryLabelBn }),
          el('h3', { class: 'item-title', style: 'margin-top:6px', text: d.titleBn }),
          el('div', { class: 'arabic-block', text: d.arabic }),
          el('p', { class: 'item-desc', text: `উচ্চারণ: ${d.pronunciation}` }),
          el('div', { class: 'quote-box', text: d.meaningBn }),
          el('p', { class: 'card-sub', text: `সূত্র: ${d.source}` }),
        ]),
      ),
    );
  } else {
    content = el(
      'div',
      { class: 'asma-grid' },
      state.data.asma.map((n) =>
        el('div', { class: 'asma-tile' }, [
          el('span', { class: 'badge-tag', text: toBn(n.number) }),
          el('div', { class: 'asma-ar', text: n.arabic }),
          el('div', { class: 'asma-bn', text: n.bnName }),
          el('div', { class: 'asma-mean', text: n.meaningBn }),
        ]),
      ),
    );
  }

  return [bar, content];
}

function renderKnowledge() {
  const subs = [
    { id: 'hadiths', label: `সহীহ হাদিস (${toBn(state.data.quranHadith.sahihHadiths.length)})` },
    { id: 'articles', label: `জ্ঞান প্রবন্ধ (${toBn(state.data.articles.items.length)})` },
    { id: 'sources', label: `প্রামাণ্য উৎস (${toBn(state.data.sources.length)})` },
  ];
  const bar = el(
    'div',
    { class: 'seg-bar' },
    subs.map((s) =>
      el('button', {
        class: `seg-btn ${state.knowledgeSub === s.id ? 'active' : ''}`,
        type: 'button',
        text: s.label,
        onclick: () => { state.knowledgeSub = s.id; renderCurrentTab(); },
      }),
    ),
  );

  let content;
  if (state.knowledgeSub === 'hadiths') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.quranHadith.sahihHadiths.map((h) =>
        el('div', { class: 'item-card', onclick: () => showHadith(h) }, [
          el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag emerald', text: `হাদিস #${toBn(h.id)}` }), el('span', { class: 'card-sub', text: h.source })]),
          el('h3', { class: 'item-title', text: h.titleBn }),
          el('p', { class: 'item-desc', text: h.textBn }),
        ]),
      ),
    );
  } else if (state.knowledgeSub === 'articles') {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.articles.items.map((ar) =>
        el('div', { class: 'item-card', onclick: () => showArticle(ar) }, [
          el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag violet', text: ar.categoryLabelBn }), el('span', { class: 'badge-tag amber', text: 'রিভিউ অপেক্ষমাণ' })]),
          el('h3', { class: 'item-title', text: ar.titleBn }),
          el('p', { class: 'item-desc', text: ar.subtitleBn }),
        ]),
      ),
    );
  } else {
    content = el(
      'div',
      { class: 'stack-list' },
      state.data.sources.map((src) =>
        el('div', { class: 'item-card', style: 'cursor:default' }, [
          el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag', text: src.tier }), el('span', { class: 'card-sub', text: src.canonicalDataset })]),
          el('h3', { class: 'item-title', text: `${src.nameBn} (${src.nameEn})` }),
          el('p', { class: 'item-desc', text: `${src.authorBn} · ${src.editionNoteBn}` }),
        ]),
      ),
    );
  }
  return [bar, content];
}

function renderStories() {
  const subs = [
    { id: 'stories', label: `গল্প ও জীবনী (${toBn(state.data.stories.length)})` },
    { id: 'journey', label: `আখিরাত সফর (${toBn(state.data.akhirah.journey.length)})` },
    { id: 'enc', label: `বিশ্বকোষ (${toBn(state.data.akhirah.encyclopedia.length)})` },
    { id: 'munajat', label: `মুনাজাত (${toBn(state.data.munajat.length)})` },
    { id: 'quiz', label: `কুইজ (${toBn(state.data.quiz.questions.length)})` },
  ];
  const bar = el(
    'div',
    { class: 'seg-bar' },
    subs.map((s) =>
      el('button', {
        class: `seg-btn ${state.storiesSub === s.id ? 'active' : ''}`,
        type: 'button',
        text: s.label,
        onclick: () => { state.storiesSub = s.id; renderCurrentTab(); },
      }),
    ),
  );

  if (state.storiesSub === 'stories') {
    const cats = [...new Set(state.data.stories.map((s) => s.categoryLabelBn).filter(Boolean))];
    const catSelect = el(
      'select',
      {
        class: 'field-select',
        'aria-label': 'গল্পের বিভাগ',
        onchange: (e) => { state.storyCategory = e.target.value; renderCurrentTab(); },
      },
      [
        el('option', { value: 'all', selected: state.storyCategory === 'all', text: `সকল বিভাগ (${toBn(state.data.stories.length)})` }),
        ...cats.map((c) => el('option', { value: c, selected: state.storyCategory === c, text: c })),
      ],
    );
    const filtered = state.storyCategory === 'all'
      ? state.data.stories
      : state.data.stories.filter((s) => s.categoryLabelBn === state.storyCategory);
    return [
      bar,
      catSelect,
      el(
        'div',
        { class: 'stack-list' },
        filtered.map((st) =>
          el('div', { class: 'item-card', onclick: () => showStory(st) }, [
            el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag violet', text: st.categoryLabelBn })]),
            el('h3', { class: 'item-title', text: st.titleBn }),
            el('p', { class: 'item-desc', text: st.subtitleBn }),
          ]),
        ),
      ),
    ];
  }

  if (state.storiesSub === 'journey') {
    return [
      bar,
      el(
        'div',
        { class: 'stack-list' },
        state.data.akhirah.journey.map((j, idx) =>
          el('div', { class: 'item-card', onclick: () => showJourney(j) }, [
            el('span', { class: 'badge-tag', text: `ধাপ ${toBn(idx + 1)}` }),
            el('h3', { class: 'item-title', style: 'margin-top:6px', text: j.titleBn }),
            el('p', { class: 'item-desc', text: j.subtitleBn }),
          ]),
        ),
      ),
    ];
  }

  if (state.storiesSub === 'enc') {
    return [
      bar,
      el(
        'div',
        { class: 'stack-list' },
        state.data.akhirah.encyclopedia.map((en) =>
          el('div', { class: 'item-card', onclick: () => showEncyclopedia(en) }, [
            el('div', { class: 'item-top' }, [el('span', { class: 'badge-tag violet', text: en.categoryLabelBn }), el('span', { class: 'badge-tag amber', text: 'রিভিউ অপেক্ষমাণ' })]),
            el('h3', { class: 'item-title', text: en.titleBn }),
            el('p', { class: 'item-desc', text: en.shortSummaryBn }),
          ]),
        ),
      ),
    ];
  }

  if (state.storiesSub === 'munajat') {
    return [
      bar,
      el(
        'div',
        { class: 'stack-list' },
        state.data.munajat.map((m) =>
          el('div', { class: 'item-card', style: 'cursor:default' }, [
            el('span', { class: 'badge-tag emerald', text: m.occasionBn || m.category }),
            el('h3', { class: 'item-title', style: 'margin-top:6px', text: m.titleBn }),
            el('div', { class: 'arabic-block', text: m.arabic }),
            el('p', { class: 'item-desc', text: `উচ্চারণ: ${m.pronunciationBn}` }),
            el('div', { class: 'quote-box', text: m.meaningBn }),
            m.referenceBn ? el('p', { class: 'card-sub', text: `সূত্র: ${m.referenceBn}` }) : null,
          ]),
        ),
      ),
    ];
  }

  // Interactive Quiz
  const pool = state.quizCat === 'all'
    ? state.data.quiz.questions
    : state.data.quiz.questions.filter((q) => q.categoryId === state.quizCat);
  const qItem = pool[state.quizIndex % pool.length];
  const catSel = el(
    'select',
    {
      class: 'field-select',
      'aria-label': 'কুইজ বিভাগ',
      onchange: (e) => {
        state.quizCat = e.target.value;
        state.quizIndex = 0;
        state.quizScore = 0;
        state.quizAnswered = null;
        renderCurrentTab();
      },
    },
    [
      el('option', { value: 'all', selected: state.quizCat === 'all', text: `সকল প্রশ্ন (${toBn(state.data.quiz.questions.length)})` }),
      ...state.data.quiz.categories.map((c) => el('option', { value: c.id, selected: state.quizCat === c.id, text: c.titleBn })),
    ],
  );

  const quizCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('span', { class: 'badge-tag', text: `${qItem.categoryBn} · প্রশ্ন ${toBn((state.quizIndex % pool.length) + 1)}/${toBn(pool.length)}` }),
      el('span', { class: 'badge-tag emerald', text: `স্কোর: ${toBn(state.quizScore)}` }),
    ]),
    el('h3', { class: 'item-title', style: 'margin-bottom:12px', text: qItem.questionBn }),
    el(
      'div',
      { class: 'stack-list' },
      qItem.optionsBn.map((opt, idx) => {
        let cls = 'quiz-opt';
        if (state.quizAnswered !== null) {
          if (idx === qItem.correctIndex) cls += ' correct';
          else if (idx === state.quizAnswered) cls += ' wrong';
        }
        return el('button', {
          class: cls,
          type: 'button',
          text: opt,
          onclick: () => {
            if (state.quizAnswered !== null) return;
            state.quizAnswered = idx;
            if (idx === qItem.correctIndex) state.quizScore += 1;
            renderCurrentTab();
          },
        });
      }),
    ),
    state.quizAnswered !== null
      ? el('div', { class: 'quote-box', style: 'margin-top:12px' }, [
          el('strong', { text: state.quizAnswered === qItem.correctIndex ? 'মাশাআল্লাহ! সঠিক উত্তর। ' : 'সঠিক উত্তর দেখে নিন: ' }),
          el('span', { text: qItem.explanationBn }),
          qItem.reference ? el('div', { class: 'card-sub', style: 'margin-top:4px', text: `সূত্র: ${qItem.reference}` }) : null,
        ])
      : null,
    el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [
      el('button', {
        class: 'btn btn-primary',
        type: 'button',
        text: 'পরবর্তী প্রশ্ন →',
        onclick: () => {
          state.quizIndex += 1;
          state.quizAnswered = null;
          renderCurrentTab();
        },
      }),
      el('button', {
        class: 'btn btn-soft',
        type: 'button',
        text: 'স্কোর রিসেট',
        onclick: () => {
          state.quizIndex = 0;
          state.quizScore = 0;
          state.quizAnswered = null;
          renderCurrentTab();
        },
      }),
    ]),
  ]);

  return [bar, catSel, quizCard];
}

function renderPolicies() {
  const m = state.data.manifest;
  const intro = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'ক্বালবে সালীম — নীতিমালা ও স্বচ্ছতা' }),
      el('span', { class: 'badge-tag emerald', text: m.license }),
    ]),
    el('p', { class: 'item-desc', text: `অ্যাপ সংস্করণ: ${m.sourceVersion} (Build ${toBn(m.sourceBuildCode)}) · অফিসিয়াল বট: ${m.botHandle}` }),
    el('div', { class: 'honest-note', text: 'আমাদের লক্ষ্য শুধুমাত্র হাদিস-কুরআন উপস্থাপন নয়; বরং সঠিক সূত্র, স্বচ্ছ রিভিউ অবস্থা, গোপনীয়তা সুরক্ষা এবং দায়িত্বশীল প্রযুক্তি ব্যবহারের মানদণ্ড বজায় রাখা।' }),
  ]);

  const list = el(
    'div',
    { class: 'stack-list' },
    POLICY_ITEMS.map((p) =>
      el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('h3', { class: 'item-title', text: p.title }),
        el('p', { class: 'item-desc', text: p.body }),
      ]),
    ),
  );

  const links = el('section', { class: 'card' }, [
    el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'অফিসিয়াল যোগাযোগ ও লিংক' }),
    el('div', { class: 'footer-links', style: 'justify-content:flex-start' }, [
      el('a', { class: 'link-btn', href: safeHref(m.playStoreUrl), target: '_blank', rel: 'noopener noreferrer', text: 'Google Play Store' }),
      el('a', { class: 'link-btn', href: safeHref(m.telegramChannelUrl), target: '_blank', rel: 'noopener noreferrer', text: 'Telegram চ্যানেল' }),
      el('a', { class: 'link-btn', href: safeHref(m.youtubeUrl), target: '_blank', rel: 'noopener noreferrer', text: 'YouTube চ্যানেল' }),
      el('a', { class: 'link-btn', href: safeHref(`mailto:${m.supportEmail}`), text: m.supportEmail }),
    ]),
  ]);

  const apiInput = el('input', { class: 'field-input', type: 'url', value: getApiBaseUrl(), placeholder: 'https://<your-railway-service>.up.railway.app' });
  const apiCard = el('section', { class: 'card' }, [
    el('h3', { class: 'card-title', style: 'margin-bottom:6px', text: 'Railway Backend API সংযোগ' }),
    el('p', { class: 'card-sub', style: 'margin-bottom:8px', text: 'GitHub Pages থেকে live Admin/RBAC ফিচার চালু করতে আপনার Railway HTTPS ডোমেইন বসিয়ে সংযোগ যাচাই করুন।' }),
    apiInput,
    el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
      el('button', {
        class: 'btn btn-primary', type: 'button', text: 'সংরক্ষণ ও Health Check',
        onclick: async () => {
          const safe = sanitizeApiBase(apiInput.value);
          if (!safe) { state.apiStatusMsg = 'শুধুমাত্র বৈধ https:// URL অনুমোদিত।'; renderCurrentTab(); return; }
          localStorage.setItem('qs_api_base', safe);
          state.apiStatusMsg = 'পরীক্ষা চলছে...'; renderCurrentTab();
          try {
            const r = await fetch(safe + '/api/health');
            const j = await r.json();
            state.apiStatusMsg = r.ok && j.ok ? 'সংযুক্ত! Bot Mode: ' + (j.botMode || 'unknown') : 'Health Check ব্যর্থ (HTTP ' + r.status + ')';
            if (r.ok && j.ok) await verifySessionWithBackend();
          } catch {
            state.apiStatusMsg = 'Railway সার্ভারে সংযোগ করা যায়নি (URL ও CORS যাচাই করুন)।';
          }
          renderCurrentTab();
        },
      }),
      el('button', {
        class: 'btn btn-soft', type: 'button', text: 'রিসেট',
        onclick: () => { localStorage.removeItem('qs_api_base'); state.apiStatusMsg = 'Same-origin মোডে রিসেট হয়েছে।'; renderCurrentTab(); },
      }),
    ]),
    state.apiStatusMsg ? el('div', { class: 'quote-box', style: 'margin-top:8px', text: state.apiStatusMsg }) : null,
  ]);
  return [intro, apiCard, list, links];
}

function renderAdmin() {
  // Never expose admin UI unless backend verified role via HMAC-SHA256
  if (!state.session || state.session.role === 'USER') {
    return [
      el('section', { class: 'card' }, [
        el('h3', { class: 'card-title', text: 'অননুমোদিত প্রবেশাধিকার' }),
        el('p', { class: 'item-desc', text: 'এই অ্যাডমিন প্যানেলটি কেবল Backend-যাচাইকৃত Primary Owner, Secondary Owner ও Supervisor-দের জন্য।' }),
      ]),
    ];
  }

  const ov = state.adminOverview;
  const isOwner = state.session.role === 'PRIMARY_OWNER' || state.session.role === 'SECONDARY_OWNER';

  const headerCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'প্রশাসনিক নিয়ন্ত্রণ কেন্দ্র (Backend RBAC)' }),
      el('span', { class: `badge-tag ${isOwner ? 'emerald' : 'amber'}`, text: state.session.roleLabel }),
    ]),
    state.adminError ? el('div', { class: 'honest-note', text: state.adminError }) : null,
    ov
      ? el('div', { class: 'stats-grid', style: 'margin-top:10px' }, [
          el('div', { class: 'stat-tile', style: 'cursor:default' }, [el('span', { class: 'stat-num', text: ov.maintenanceMode ? 'ON' : 'OFF' }), el('span', { class: 'stat-label', text: 'মেইনটেন্যান্স' })]),
          el('div', { class: 'stat-tile', style: 'cursor:default' }, [el('span', { class: 'stat-num', text: toBn(ov.flagsCount) }), el('span', { class: 'stat-label', text: 'সংশোধন ফ্ল্যাগ' })]),
          el('div', { class: 'stat-tile', style: 'cursor:default' }, [el('span', { class: 'stat-num', text: toBn(state.session.permissions.length) }), el('span', { class: 'stat-label', text: 'অনুমতি সংখ্যা' })]),
          el('div', { class: 'stat-tile', style: 'cursor:default' }, [el('span', { class: 'stat-num', text: isOwner ? toBn(ov.governance?.supervisorCount || 0) : 'সীমিত' }), el('span', { class: 'stat-label', text: 'Supervisor' })]),
        ])
      : el('p', { class: 'item-desc', text: 'অ্যাডমিন ডেটা লোড হচ্ছে...' }),
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px' }, [
      el('button', { class: 'btn btn-soft', type: 'button', text: 'তথ্য রিফ্রেশ', onclick: () => refreshAdminData() }),
      isOwner && ov
        ? el('button', {
            class: ov.maintenanceMode ? 'btn btn-primary' : 'btn btn-danger',
            type: 'button',
            text: ov.maintenanceMode ? 'মেইনটেন্যান্স বন্ধ করুন' : 'মেইনটেন্যান্স চালু করুন',
            onclick: () => toggleMaintenance(!ov.maintenanceMode),
          })
        : null,
    ]),
  ]);

  const secInput = el('input', { class: 'field-input', placeholder: 'বিভাগ (যেমন: hadiths, articles, stories)' });
  const itemInput = el('input', { class: 'field-input', placeholder: 'আইটেম আইডি বা নম্বর (ঐচ্ছিক)' });
  const noteInput = el('textarea', { class: 'field-textarea', placeholder: 'সংশোধন বা পর্যালোচনার নোট লিখুন...' });
  const flagCard = el('section', { class: 'card' }, [
    el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'সংশোধন ফ্ল্যাগ জমা দিন' }),
    secInput,
    itemInput,
    noteInput,
    el('button', {
      class: 'btn btn-primary',
      type: 'button',
      text: 'ফ্ল্যাগ সংরক্ষণ করুন',
      onclick: async () => {
        await submitCorrectionFlag(secInput.value, itemInput.value, noteInput.value);
        secInput.value = '';
        itemInput.value = '';
        noteInput.value = '';
      },
    }),
  ]);

  const auditCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'অডিট লগ' }),
      el('span', { class: 'badge-tag', text: isOwner ? 'পূর্ণ লগ' : 'সীমিত লগ' }),
    ]),
    state.adminAudit.length
      ? el(
          'div',
          { class: 'stack-list' },
          state.adminAudit.map((row) =>
            el('div', { class: 'audit-row' }, [
              el('strong', { text: `[${row.outcome}] ${row.actorRole} → ${row.action}` }),
              el('div', { class: 'card-sub', text: `${row.ts || ''} · ${row.source || ''}${row.target ? ' · ' + row.target : ''}` }),
            ]),
          ),
        )
      : el('p', { class: 'card-sub', text: 'কোনো অডিট এন্ট্রি নেই।' }),
  ]);


  const pTitle = el('input', { class: 'field-input', placeholder: 'পোস্টের শিরোনাম (যেমন: 🌙 আজকের রিমাইন্ডার)' });
  const pHeaders = el('input', { class: 'field-input', placeholder: 'টেবিল হেডার (ঐচ্ছিক, | দিয়ে আলাদা: ওয়াক্ত | সময় | আমল)' });
  const pRows = el('textarea', { class: 'field-textarea', placeholder: 'টেবিল সারি (ঐচ্ছিক, প্রতি লাইনে ১টি সারি | দিয়ে):\nফজর | ৫:৩০ | আয়াতুল কুরসি\nযোহর | ১:০৫ | ৪+৪+২ রাকাত' });
  const pBody = el('textarea', { class: 'field-textarea', placeholder: 'মূল বার্তা বা বিস্তারিত লেখা...' });
  const pQuote = el('input', { class: 'field-input', placeholder: 'হাদিস/কুরআনের উদ্ধৃতি (ঐচ্ছিক, expandable quote হবে)' });

  const parseTable = () => {
    const headers = pHeaders.value.trim() ? pHeaders.value.split('|').map((x) => x.trim()).filter(Boolean).slice(0, 4) : [];
    const rows = pRows.value.trim()
      ? pRows.value.split('\n').map((ln) => ln.trim()).filter(Boolean).slice(0, 15).map((ln) => ln.split('|').map((c) => c.trim()))
      : [];
    return { headers, rows };
  };

  const composerCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: isOwner ? '📢 সরাসরি চ্যানেল পোস্ট ও টেবিল কম্পোজার' : '📝 ড্রাফট পোস্ট জমা দিন' }),
      el('span', { class: `badge-tag ${isOwner ? 'emerald' : 'amber'}`, text: ov?.channelTarget || '@QalbeSalimOfficial' }),
    ]),
    state.adminNotice ? el('div', { class: 'quote-box', text: state.adminNotice }) : null,
    pTitle, pHeaders, pRows, pBody, pQuote,
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' }, [
      isOwner
        ? el('button', {
            class: 'btn btn-primary', type: 'button', text: '📢 চ্যানেলে সরাসরি পোস্ট করুন',
            onclick: async () => {
              const { headers, rows } = parseTable();
              await publishAdminPost({ title: pTitle.value, body: pBody.value, quote: pQuote.value, headers, rows, previewOnly: false });
            },
          })
        : null,
      isOwner
        ? el('button', {
            class: 'btn btn-soft', type: 'button', text: '👁 আমার চ্যাটে প্রিভিউ পাঠান',
            onclick: async () => {
              const { headers, rows } = parseTable();
              await publishAdminPost({ title: pTitle.value, body: pBody.value, quote: pQuote.value, headers, rows, previewOnly: true });
            },
          })
        : null,
      el('button', {
        class: 'btn btn-soft', type: 'button', text: '📝 ড্রাফট হিসেবে সংরক্ষণ করুন',
        onclick: async () => {
          const { headers, rows } = parseTable();
          await submitAdminDraft({ title: pTitle.value, body: pBody.value, quote: pQuote.value, headers, rows });
        },
      }),
    ]),
  ]);

  const draftsCard = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'ড্রাফট তালিকা' }),
      el('span', { class: 'badge-tag', text: `${toBn((state.adminDrafts || []).length)}টি` }),
    ]),
    state.adminDrafts && state.adminDrafts.length
      ? el('div', { class: 'stack-list' }, state.adminDrafts.map((d) =>
          el('div', { class: 'audit-row' }, [
            el('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap' }, [
              el('strong', { text: `${d.title || 'Draft'} (${d.status})` }),
              isOwner && d.status === 'pending'
                ? el('button', {
                    class: 'btn btn-primary', style: 'padding:5px 11px;font-size:0.78rem', type: 'button', text: 'চ্যানেলে প্রকাশ',
                    onclick: () => publishAdminPost({ title: d.title, body: d.body, quote: d.quote, headers: d.headers || [], rows: d.rows || [], previewOnly: false, draftId: d.id }),
                  })
                : null,
            ]),
            el('div', { class: 'card-sub', text: `${d.authorRole} · ${(d.body || '').slice(0, 110)}` }),
          ]),
        ))
      : el('p', { class: 'card-sub', text: 'কোনো ড্রাফট নেই।' }),
  ]);

  return [headerCard, composerCard, draftsCard, flagCard, auditCard];
}

function renderCurrentTab() {
  const main = document.getElementById('appMain');
  if (!state.data) return;
  let nodes = [];
  if (state.tab === 'home') nodes = renderHome();
  else if (state.tab === 'quran') nodes = renderQuran();
  else if (state.tab === 'knowledge') nodes = renderKnowledge();
  else if (state.tab === 'stories') nodes = renderStories();
  else if (state.tab === 'hub') nodes = renderFeaturesHub({
    el, state, getCity, calcPrayerTimes, formatHijriDate, safeHref, toBn, openReader,
    rerender: renderCurrentTab,
    openFeature: (id) => {
      if (id === 'stories') { state.storiesSub = 'stories'; switchTab('stories'); }
      else if (id === 'akhirah') { state.storiesSub = 'enc'; switchTab('stories'); }
      else if (id === 'quiz') { state.storiesSub = 'quiz'; switchTab('stories'); }
      else { state.hubFeature = id; renderCurrentTab(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    },
  });
  else if (state.tab === 'policies') nodes = renderPolicies();
  else if (state.tab === 'admin') nodes = renderAdmin();
  main.replaceChildren(...nodes);
}

function switchTab(tab) {
  if (tab === 'admin' && (!state.session || state.session.role === 'USER')) return;
  state.tab = tab;
  document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  renderCurrentTab();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (tab === 'admin') refreshAdminData();
}

// ===== BACKEND RBAC API CALLS =====


function sanitizeApiBase(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return '';
    return u.origin;
  } catch {
    return '';
  }
}

function getApiBaseUrl() {
  const qs = new URLSearchParams(window.location.search);
  const fromQuery = sanitizeApiBase(qs.get('api') || '');
  if (fromQuery) {
    try { localStorage.setItem('qs_api_base', fromQuery); } catch { /* noop */ }
    return fromQuery;
  }
  const fromStorage = sanitizeApiBase(localStorage.getItem('qs_api_base') || '');
  if (fromStorage) return fromStorage;
  return sanitizeApiBase(window.QS_CONFIG?.apiBaseUrl || '');
}

function apiUrl(apiPath) {
  const base = getApiBaseUrl();
  const clean = apiPath.startsWith('/') ? apiPath : '/' + apiPath;
  return base ? base + clean : '.' + clean;
}

function getInitDataHeader() {
  const raw = tg?.initData || '';
  return raw ? { 'X-Telegram-Init-Data': raw } : null;
}

async function verifySessionWithBackend() {
  const headers = getInitDataHeader();
  if (!headers) return; // Running outside Telegram WebApp or pure static mode
  try {
    const res = await fetch(apiUrl('/api/auth/session'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({}),
    });
    if (!res.ok) return;
    const json = await res.json();
    if (json && json.ok && json.role && json.role !== 'USER') {
      state.session = json;
      document.getElementById('navAdminBtn').classList.remove('hidden');
      const banner = document.getElementById('statusBanner');
      banner.textContent = `যাচাইকৃত প্রশাসনিক ভূমিকা: ${json.roleLabel}`;
      banner.classList.remove('hidden');
    }
  } catch {
    // Expected when hosted purely on static GitHub Pages without live API backend
  }
}

async function refreshAdminData() {
  const headers = getInitDataHeader();
  if (!headers || !state.session) return;
  state.adminError = '';
  try {
    const [ovRes, audRes, drfRes] = await Promise.all([
      fetch(apiUrl('/api/admin/overview'), { headers }),
      fetch(apiUrl('/api/admin/audit?limit=25'), { headers }),
      fetch(apiUrl('/api/admin/drafts'), { headers }),
    ]);
    if (ovRes.ok) state.adminOverview = await ovRes.json();
    else state.adminError = 'অ্যাডমিন ওভারভিউ অনুমতি প্রত্যাখ্যাত হয়েছে।';
    if (audRes.ok) {
      const aj = await audRes.json();
      state.adminAudit = Array.isArray(aj.entries) ? aj.entries : [];
    }
    if (drfRes.ok) {
      const dj = await drfRes.json();
      state.adminDrafts = Array.isArray(dj.drafts) ? dj.drafts : [];
    }
  } catch {
    state.adminError = 'Backend সার্ভারে সংযোগ করা যায়নি।';
  }
  if (state.tab === 'admin') renderCurrentTab();
}

async function toggleMaintenance(enabled) {
  const headers = getInitDataHeader();
  if (!headers) return;
  try {
    const res = await fetch(apiUrl('/api/admin/maintenance'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ enabled }),
    });
    if (!res.ok) {
      state.adminError = 'কেবল Owner মেইনটেন্যান্স মোড পরিবর্তন করতে পারবেন।';
      renderCurrentTab();
      return;
    }
    await refreshAdminData();
  } catch {
    state.adminError = 'অনুরোধ সম্পন্ন করা যায়নি।';
    renderCurrentTab();
  }
}


async function publishAdminPost(payload) {
  const headers = getInitDataHeader();
  if (!headers) return;
  state.adminError = '';
  state.adminNotice = '';
  try {
    const res = await fetch(apiUrl('/api/admin/publish'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      state.adminError = j.error === 'OWNER_ONLY'
        ? 'চ্যানেলে সরাসরি পোস্ট কেবল Owner করতে পারবেন।'
        : 'পোস্ট করা যায়নি। নিশ্চিত করুন বটটি চ্যানেলে Admin হিসেবে যুক্ত আছে।';
    } else {
      state.adminNotice = payload.previewOnly
        ? '✅ প্রিভিউ আপনার Telegram চ্যাটে পাঠানো হয়েছে!'
        : `✅ পোস্ট সফলভাবে ${j.target || 'চ্যানেলে'} প্রকাশিত হয়েছে!`;
    }
    await refreshAdminData();
  } catch {
    state.adminError = 'Backend সার্ভারে সংযোগ করা যায়নি।';
    renderCurrentTab();
  }
}

async function submitAdminDraft(payload) {
  const headers = getInitDataHeader();
  if (!headers) return;
  state.adminError = '';
  state.adminNotice = '';
  try {
    const res = await fetch(apiUrl('/api/admin/drafts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
    });
    if (!res.ok) state.adminError = 'ড্রাফট জমা দেওয়া যায়নি (শিরোনাম বা লেখা দিন)।';
    else state.adminNotice = '✅ ড্রাফট সংরক্ষিত হয়েছে! Owner অনুমোদনের পর প্রকাশ করতে পারবেন।';
    await refreshAdminData();
  } catch {
    state.adminError = 'Backend সার্ভারে সংযোগ ব্যর্থ হয়েছে।';
    renderCurrentTab();
  }
}

async function submitCorrectionFlag(section, itemId, note) {
  const headers = getInitDataHeader();
  if (!headers) return;
  if (!section.trim() || !note.trim()) {
    state.adminError = 'বিভাগ এবং নোট পূরণ করা আবশ্যক।';
    renderCurrentTab();
    return;
  }
  try {
    const res = await fetch(apiUrl('/api/admin/flags'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ section: section.trim(), itemId: itemId.trim(), note: note.trim() }),
    });
    if (!res.ok) {
      state.adminError = 'ফ্ল্যাগ জমা দেওয়া যায়নি।';
      renderCurrentTab();
      return;
    }
    await refreshAdminData();
  } catch {
    state.adminError = 'Backend সার্ভারে সংযোগ ব্যর্থ হয়েছে।';
    renderCurrentTab();
  }
}

// ===== BOOTSTRAP =====

async function loadCorpus() {
  const files = [
    ['manifest', './data/manifest.json'],
    ['surahs', './data/surahs.json'],
    ['quranHadith', './data/quran_hadith.json'],
    ['asma', './data/asmaul_husna.json'],
    ['stories', './data/stories.json'],
    ['akhirah', './data/akhirah.json'],
    ['articles', './data/articles.json'],
    ['munajat', './data/munajat.json'],
    ['quiz', './data/quiz.json'],
    ['sources', './data/sources.json'],
    ['nooraniQaida', './data/noorani_qaida.json'],
    ['dailySunnah', './data/daily_sunnah.json'],
    ['azanLibrary', './data/azan_library.json'],
    ['babyNames', './data/baby_names.json'],
    ['familySunnah', './data/family_sunnah.json'],
    ['madhhabGuide', './data/madhhab_guide.json'],
    ['shirkBidah', './data/shirk_bidah.json'],
    ['akhiratKhutbah', './data/akhirat_khutbah.json'],
  ];
  const entries = await Promise.all(
    files.map(async ([k, url]) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Failed to load ${url}`);
      return [k, await r.json()];
    }),
  );
  return Object.fromEntries(entries);
}

function wireEvents() {
  document.getElementById('btnTheme').addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });
  document.getElementById('btnSearchQuick').addEventListener('click', openSearch);
  document.getElementById('btnCloseSearch').addEventListener('click', closeSearch);
  document.getElementById('btnCloseModal').addEventListener('click', closeReader);
  document.getElementById('searchInput').addEventListener('input', (e) => renderSearchResults(e.target.value));
  document.getElementById('readerModal').addEventListener('click', (e) => {
    if (e.target.id === 'readerModal') closeReader();
  });
  document.getElementById('searchModal').addEventListener('click', (e) => {
    if (e.target.id === 'searchModal') closeSearch();
  });
  document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  if (state.clockTimer) clearInterval(state.clockTimer);
  state.clockTimer = setInterval(() => {
    const node = document.getElementById('liveClockText');
    if (node) node.textContent = formatClock(getCityParts(new Date(), getCity().tz));
  }, 1000);
}

async function init() {
  applyTheme(state.theme);
  wireEvents();
  try {
    state.data = await loadCorpus();
    try {
      const tr = await fetch(apiUrl('/api/public/tables'));
      if (tr.ok) {
        const tj = await tr.json();
        state.data.islamicTables = tj.tables || [];
        state.data.dailyReminders = tj.reminders || [];
      }
    } catch { /* fallback if backend offline */ }
    renderCurrentTab();
    await verifySessionWithBackend();
  } catch {
    document.getElementById('appMain').replaceChildren(
      el('section', { class: 'card' }, [
        el('h3', { class: 'card-title', text: 'ডেটা লোড করতে সমস্যা হয়েছে' }),
        el('p', { class: 'item-desc', text: 'অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করে পেজটি পুনরায় লোড করুন।' }),
      ]),
    );
  }
}

init();
