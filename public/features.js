/**
 * Extended Play Store Qalbe Salim features module for the Official Telegram Mini App.
 * Includes: All Features Hub, Azan Library (with audio player + Dua), Qibla Compass,
 * Zakat Calculator, Ramadan/Hijri Calendar & Countdown, Noorani Qaida (29 letters + 17 Makharij),
 * Daily Sunnah Amal Checklist, Islamic Baby Names (144 + forbidden rules), Family Sunnah,
 * Shirk & Bid'ah Library, Four Madhhab Guide, Akhirat Khutbah, Namaz/Wudu/Janazah Guide,
 * Personal Dua Diary (localStorage). Strictly XSS-safe (textContent only; zero innerHTML).
 */

const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

const FEATURE_TILES = [
  { id: 'stories', icon: '📖', title: 'ইসলামী গল্প', sub: '৭০+ গল্প ও জীবনী', color: 'violet' },
  { id: 'azan', icon: '🕌', title: 'আজান লাইব্রেরি', sub: '১৪টি মুয়াজ্জিন ও দোয়া', color: 'blue' },
  { id: 'qibla', icon: '🧭', title: 'কিবলা কম্পাস', sub: 'সঠিক কাবা দিক', color: 'cyan' },
  { id: 'ramadan', icon: '🌙', title: 'রমজান ও ক্যালেন্ডার', sub: 'সাহরি, ইফতার ও দিবস', color: 'emerald' },
  { id: 'zakat', icon: '💰', title: 'যাকাত ক্যালকুলেটর', sub: 'নিসাব ও ২.৫% হিসাব', color: 'amber' },
  { id: 'noorani', icon: '🔤', title: 'নূরানী কায়েদা', sub: '২৯ হরফ, ১৭ মাখরাজ', color: 'cyan' },
  { id: 'sunnah', icon: '☀️', title: 'দৈনিক সুন্নাহ আমল', sub: '৮৫টি আমলের চেকলিস্ট', color: 'emerald' },
  { id: 'namaz', icon: '🧎', title: 'নামাজ ও জানাজা', sub: 'ওযু, রাকাত ও জানাজা', color: 'blue' },
  { id: 'names', icon: '👶', title: 'ইসলামী শিশুর নাম', sub: '১৪৪+ নাম ও নিষেধাজ্ঞা', color: 'violet' },
  { id: 'family', icon: '🏡', title: 'পারিবারিক সুন্নাহ', sub: 'জন্ম-পূর্ব, উত্তর ও দাম্পত্য', color: 'emerald' },
  { id: 'shirk', icon: '🛡️', title: 'তাওহীদ ও শিরক', sub: '৫৭টি আকিদা বিষয়', color: 'amber' },
  { id: 'madhhab', icon: '⚖️', title: 'মাজহাব গাইড', sub: 'মতভিন্নতার আদব', color: 'indigo' },
  { id: 'khutbah', icon: '🎙️', title: 'আখিরাত খুতবা', sub: '৮টি হৃদয়স্পর্শী বয়ান', color: 'violet' },
  { id: 'akhirah', icon: '✨', title: 'আখিরাত ও বিশ্বকোষ', sub: 'সফর, জান্নাত ও মুনাজাত', color: 'blue' },
  { id: 'quiz', icon: '🎯', title: 'ইসলামী কুইজ', sub: '১২৫টি যাচাইকৃত প্রশ্ন', color: 'cyan' },
  { id: 'tables', icon: '📋', title: 'ইসলামী টেবিল', sub: 'নামাজ, রমজান, যাকাত ও রিমাইন্ডার', color: 'blue' },
  { id: 'diary', icon: '📝', title: 'ব্যক্তিগত দোয়া ডায়েরি', sub: 'শুধু আপনার ডিভাইসে', color: 'emerald' },
];

const WUDU_STEPS = [
  '১. নিয়ত করা ও “বিসমিল্লাহ” বলা।',
  '২. দুই হাতের কব্জি পর্যন্ত তিনবার ধৌত করা।',
  '৩. তিনবার কুলি করা ও নাকে পানি দিয়ে পরিষ্কার করা।',
  '৪. সম্পূর্ণ মুখমণ্ডল তিনবার ধৌত করা।',
  '৫. কনুইসহ ডান হাত, অতঃপর বাম হাত তিনবার ধৌত করা।',
  '৬. মাথা ও কান মাসেহ করা (একবার)।',
  '৭. টাখনুসহ ডান পা, অতঃপর বাম পা তিনবার ধৌত করা।',
  '৮. শেষে কালেমা শাহাদাত পাঠ করা।',
];

const RAKAT_TABLE = [
  { name: 'ফজর', fard: '২', sunnah: '২ (আগে)', witr: '-' },
  { name: 'যোহর', fard: '৪', sunnah: '৪ (আগে) + ২ (পরে)', witr: '-' },
  { name: 'আসর', fard: '৪', sunnah: '৪ (গাইরে মুয়াক্কাদা)', witr: '-' },
  { name: 'মাগরিব', fard: '৩', sunnah: '২ (পরে)', witr: '-' },
  { name: 'এশা', fard: '৪', sunnah: '২ (পরে)', witr: '৩ ওয়াজিব' },
  { name: 'জুমুআ', fard: '২', sunnah: '৪ (আগে) + ৪ (পরে)', witr: '-' },
];

const ISLAMIC_DAYS = [
  { hijri: '১ মহররম', name: 'হিজরি নববর্ষ', note: 'নতুন ইসলামী বর্ষের সূচনা ও আত্মপর্যালোচনা' },
  { hijri: '১০ মহররম', name: 'আশুরা', note: 'নফল রোজা ও মুসা (আ.)-এর স্মরণ (৯ ও ১০ অথবা ১০ ও ১১)' },
  { hijri: '১২ রবিউল আউয়াল', name: 'সীরাত পাঠের মাস', note: 'নবীজি (সা.)-এর জীবনাদর্শ অধ্যয়ন' },
  { hijri: '২৭ রজব', name: 'রজব মাসের স্মরণ', note: 'পাঁচ ওয়াক্ত নামাজের গুরুত্ব ও আত্মশুদ্ধি' },
  { hijri: '১৫ শাবান', name: 'মধ্য শাবান', note: 'নফল ইবাদত, ক্ষমা প্রার্থনা ও রমজানের প্রস্তুতি' },
  { hijri: '১ রমজান', name: 'পবিত্র রমজান শুরু', note: 'সিয়াম, তারাবিহ, কুরআন তিলাওয়াত ও দান-সদকা' },
  { hijri: '২১–২৯ রমজান', name: 'লাইলাতুল কদর অন্বেষণ', note: 'শেষ দশকের বিজোড় রাতসমূহে বিশেষ ইবাদত' },
  { hijri: '১ শাওয়াল', name: 'ঈদুল ফিতর', note: 'সদকাতুল ফিতর, ঈদের নামাজ ও ভ্রাতৃত্ব' },
  { hijri: '৯ জিলহজ', name: 'আরাফার দিন', note: 'নফল রোজা ও তাকবীরে তাশরীক' },
  { hijri: '১০ জিলহজ', name: 'ঈদুল আজহা', note: 'কুরবানি ও ইবরাহীম (আ.)-এর ত্যাগের শিক্ষা' },
];

function computeQiblaBearing(latDeg, lngDeg) {
  const rad = Math.PI / 180;
  const lat1 = latDeg * rad;
  const lat2 = KAABA_LAT * rad;
  const dLng = (KAABA_LNG - lngDeg) * rad;
  const y = Math.sin(dLng);
  const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLng);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

function computeDistanceKm(latDeg, lngDeg) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (KAABA_LAT - latDeg) * rad;
  const dLng = (KAABA_LNG - lngDeg) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(latDeg * rad) * Math.cos(KAABA_LAT * rad) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createQiblaCompassSvg(bearingDeg) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 220 220');
  svg.setAttribute('style', 'width:210px;height:210px;margin:10px auto;display:block');

  const circle = (cx, cy, r, fill, stroke, sw) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r);
    c.setAttribute('fill', fill); c.setAttribute('stroke', stroke); c.setAttribute('stroke-width', sw);
    return c;
  };
  svg.appendChild(circle(110, 110, 98, 'var(--bg-soft)', 'var(--brand-ocean)', 3));
  svg.appendChild(circle(110, 110, 74, 'none', 'var(--border)', 1.5));

  for (const [label, x, y] of [['N', 110, 26], ['E', 194, 115], ['S', 110, 203], ['W', 26, 115]]) {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x); t.setAttribute('y', y);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', label === 'N' ? '#dc2626' : 'var(--text-muted)');
    t.setAttribute('font-size', '14'); t.setAttribute('font-weight', '800');
    t.textContent = label;
    svg.appendChild(t);
  }

  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', `rotate(${bearingDeg.toFixed(1)} 110 110)`);
  const arrow = document.createElementNS(NS, 'polygon');
  arrow.setAttribute('points', '110,28 122,110 110,96 98,110');
  arrow.setAttribute('fill', '#0d47a1');
  g.appendChild(arrow);
  const tail = document.createElementNS(NS, 'polygon');
  tail.setAttribute('points', '110,188 118,110 110,122 102,110');
  tail.setAttribute('fill', '#00a3e0');
  g.appendChild(tail);
  svg.appendChild(g);
  svg.appendChild(circle(110, 110, 9, '#0d9488', '#fff', 2.5));
  return svg;
}

function readJsonList(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function renderFeaturesHub(ctx) {
  const { el, state, rerender, openFeature } = ctx;
  const active = state.hubFeature || 'menu';

  const backBar = active !== 'menu'
    ? el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px' }, [
        el('button', {
          class: 'btn btn-soft',
          type: 'button',
          text: '← সব ফিচারে ফিরুন',
          onclick: () => { state.hubFeature = 'menu'; rerender(); },
        }),
        el('span', { class: 'badge-tag', text: FEATURE_TILES.find((f) => f.id === active)?.title || active }),
      ])
    : null;

  if (active === 'menu') {
    const header = el('section', { class: 'card' }, [
      el('div', { class: 'card-header' }, [
        el('h3', { class: 'card-title', text: 'ক্বালবে সালীম — সকল ফিচার হাব' }),
        el('span', { class: 'badge-tag emerald', text: 'Play Store পূর্ণাঙ্গ' }),
      ]),
      el('p', { class: 'item-desc', text: 'কুরআন, হাদিস, আজান, কিবলা, যাকাত, নূরানী কায়েদা, দৈনিক সুন্নাহ, শিশুর নাম, আখিরাত ও কুইজ — সবকিছু এক জায়গায়।' }),
    ]);
    const grid = el(
      'div',
      { class: 'hub-grid' },
      FEATURE_TILES.map((f) =>
        el('button', {
          class: 'hub-tile',
          type: 'button',
          onclick: () => openFeature(f.id),
        }, [
          el('span', { class: `hub-icon nav-${f.color}`, text: f.icon }),
          el('span', { class: 'hub-title', text: f.title }),
          el('span', { class: 'hub-sub', text: f.sub }),
        ]),
      ),
    );
    return [header, grid];
  }

  let viewNodes = [];
  if (active === 'azan') viewNodes = renderAzan(ctx);
  else if (active === 'qibla') viewNodes = renderQibla(ctx);
  else if (active === 'ramadan') viewNodes = renderRamadan(ctx);
  else if (active === 'zakat') viewNodes = renderZakat(ctx);
  else if (active === 'noorani') viewNodes = renderNoorani(ctx);
  else if (active === 'sunnah') viewNodes = renderDailySunnah(ctx);
  else if (active === 'namaz') viewNodes = renderNamazGuide(ctx);
  else if (active === 'names') viewNodes = renderBabyNames(ctx);
  else if (active === 'family') viewNodes = renderFamilySunnah(ctx);
  else if (active === 'shirk') viewNodes = renderShirkBidah(ctx);
  else if (active === 'madhhab') viewNodes = renderMadhhab(ctx);
  else if (active === 'khutbah') viewNodes = renderKhutbah(ctx);
  else if (active === 'tables') viewNodes = renderIslamicTables(ctx);
  else if (active === 'diary') viewNodes = renderDiary(ctx);
  else viewNodes = [el('section', { class: 'card' }, [el('p', { text: 'ফিচার লোড হচ্ছে...' })])];

  return [backBar, ...viewNodes].filter(Boolean);
}

function renderAzan({ el, state, safeHref }) {
  const tracks = state.data.azanLibrary || [];
  const duaCard = el('section', { class: 'card' }, [
    el('h3', { class: 'card-title', style: 'margin-bottom:6px', text: 'আজানের পরের দোয়া' }),
    el('div', { class: 'arabic-block', text: 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ' }),
    el('div', { class: 'quote-box', text: 'অর্থ: হে আল্লাহ! এই পরিপূর্ণ আহ্বান ও প্রতিষ্ঠিত নামাজের রব, মুহাম্মদ (সা.)-কে ওসিলা ও মর্যাদা দান করুন এবং তাঁকে সেই প্রশংসিত স্থানে পৌঁছে দিন, যার ওয়াদা আপনি তাঁকে দিয়েছেন। (সহীহ বুখারী)' }),
    el('p', { class: 'card-sub', text: 'ফজরের আজানে বিশেষ বাক্য: “আস-সালাতু খাইরুম মিনান নাউম” — ঘুমের চেয়ে নামাজ উত্তম।' }),
  ]);
  const list = el(
    'div',
    { class: 'stack-list' },
    tracks.map((t) => {
      const audioSrc = safeHref(t.audioUrl);
      const audioEl = audioSrc.startsWith('https://')
        ? el('audio', { controls: true, preload: 'none', style: 'width:100%;margin-top:8px', src: audioSrc })
        : null;
      return el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('div', { class: 'item-top' }, [
          el('span', { class: 'badge-tag', text: `${t.flag || '🕌'} ${t.styleTag || 'Azan'}` }),
          el('span', { class: 'card-sub', text: t.approxSize || '' }),
        ]),
        el('h3', { class: 'item-title', text: t.titleBn || t.titleEn }),
        el('p', { class: 'item-desc', text: `${t.masjidBn || t.masjidEn} · ${t.sourceCredit || ''}` }),
        audioEl,
      ]);
    }),
  );
  return [duaCard, list];
}

function renderQibla({ el, getCity, toBn }) {
  const city = getCity();
  const bearing = computeQiblaBearing(city.lat, city.lng);
  const distKm = Math.round(computeDistanceKm(city.lat, city.lng));
  return [
    el('section', { class: 'card', style: 'text-align:center' }, [
      el('h3', { class: 'card-title', text: `কিবলা নির্দেশক — ${city.label}` }),
      el('p', { class: 'card-sub', text: `কাবা শরীফ পর্যন্ত আনুমানিক দূরত্ব: ${toBn(distKm)} কি.মি.` }),
      createQiblaCompassSvg(bearing),
      el('div', { class: 'clock-pill', style: 'margin:6px auto', text: `উত্তর থেকে কোণ: ${toBn(bearing.toFixed(1))}°` }),
      el('p', { class: 'item-desc', text: 'হোম পেজ থেকে শহর পরিবর্তন করলে কিবলা কোণ স্বয়ংক্রিয়ভাবে হালনাগাদ হয়। (উত্তর দিককে সামনে রেখে তীরের দিকে মুখ করুন।)' }),
    ]),
  ];
}

function renderRamadan({ el, getCity, calcPrayerTimes, formatHijriDate, toBn }) {
  const city = getCity();
  const now = new Date();
  const prayer = calcPrayerTimes(city, now);
  const fajr = prayer.items.find((x) => x.key === 'fajr');
  const sunrise = prayer.items.find((x) => x.key === 'sunrise');
  const maghrib = prayer.items.find((x) => x.key === 'maghrib');

  const card = el('section', { class: 'hero-salam' }, [
    el('span', { class: 'hero-pill', text: formatHijriDate(now, city.tz) }),
    el('h3', { class: 'hero-bn', style: 'margin-top:12px;font-size:1.25rem', text: `আজকের সাহরি ও ইফতার — ${city.label}` }),
    el('div', { class: 'prayer-grid', style: 'margin-top:14px;grid-template-columns:repeat(3,minmax(0,1fr))' }, [
      el('div', { class: 'prayer-tile', style: 'background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.28);color:#fff' }, [el('span', { class: 'prayer-name', text: 'সাহরি শেষ' }), el('span', { class: 'prayer-time', text: fajr?.text || '-' })]),
      el('div', { class: 'prayer-tile', style: 'background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.28);color:#fff' }, [el('span', { class: 'prayer-name', text: 'সূর্যোদয়' }), el('span', { class: 'prayer-time', text: sunrise?.text || '-' })]),
      el('div', { class: 'prayer-tile', style: 'background:rgba(255,255,255,.22);border-color:rgba(255,255,255,.4);color:#fff' }, [el('span', { class: 'prayer-name', text: 'ইফতার' }), el('span', { class: 'prayer-time', text: maghrib?.text || '-' })]),
    ]),
  ]);

  const list = el('div', { class: 'stack-list' }, ISLAMIC_DAYS.map((d) =>
    el('div', { class: 'item-card', style: 'cursor:default' }, [
      el('span', { class: 'badge-tag emerald', text: d.hijri }),
      el('h3', { class: 'item-title', style: 'margin-top:5px', text: d.name }),
      el('p', { class: 'item-desc', text: d.note }),
    ]),
  ));
  return [card, el('p', { class: 'card-sub', text: `উল্লেখ্য: চন্দ্রদর্শনের ভিত্তিতে তারিখ ±১ দিন পরিবর্তিত হতে পারে।` }), list];
}

function renderZakat({ el, toBn }) {
  const cashIn = el('input', { class: 'field-input', type: 'number', min: '0', placeholder: 'নগদ ও ব্যাংক ব্যালেন্স (যেমন 100000)' });
  const goldIn = el('input', { class: 'field-input', type: 'number', min: '0', placeholder: 'সোনা/রুপার বর্তমান বাজারমূল্য' });
  const invIn = el('input', { class: 'field-input', type: 'number', min: '0', placeholder: 'ব্যবসায়িক পণ্য / বিনিয়োগ' });
  const debtIn = el('input', { class: 'field-input', type: 'number', min: '0', placeholder: 'পরিশোধযোগ্য ঋণ (বাদ যাবে)' });
  const nisabIn = el('input', { class: 'field-input', type: 'number', min: '0', value: '85000', placeholder: 'নিসাব সীমা (রুপার/সোনার বর্তমান মূল্য অনুযায়ী)' });
  const resultBox = el('div', { class: 'quote-box', text: 'মান বসিয়ে “যাকাত হিসাব করুন” বাটনে চাপুন।' });

  const calc = () => {
    const net = (Number(cashIn.value) || 0) + (Number(goldIn.value) || 0) + (Number(invIn.value) || 0) - (Number(debtIn.value) || 0);
    const nisab = Number(nisabIn.value) || 0;
    if (net >= nisab && nisab > 0) {
      const zakat = Math.round(net * 0.025);
      resultBox.textContent = `নিট যাকাতযোগ্য সম্পদ: ${toBn(net)} · প্রদেয় যাকাত (২.৫%): ${toBn(zakat)} (আল্লাহ আপনার দান কবুল করুন)।`;
    } else {
      resultBox.textContent = `নিট সম্পদ: ${toBn(Math.max(0, net))} — এটি আপনার নির্ধারিত নিসাব (${toBn(nisab)}) সীমার নিচে; এই মুহূর্তে যাকাত ফরজ নয়।`;
    }
  };

  return [
    el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'যাকাত ক্যালকুলেটর (২.৫%)' }),
      el('p', { class: 'card-sub', style: 'margin-bottom:10px', text: 'সঠিক নিসাব জানতে স্থানীয় বাজারের ৮৭.৪৮ গ্রাম সোনা অথবা ৬১২.৩৬ গ্রাম রুপার বর্তমান মূল্য ব্যবহার করুন।' }),
      cashIn, goldIn, invIn, debtIn, nisabIn,
      el('button', { class: 'btn btn-primary', type: 'button', text: 'যাকাত হিসাব করুন', onclick: calc }),
      resultBox,
    ]),
  ];
}

function renderNoorani({ el, state, rerender, toBn }) {
  const nq = state.data.nooraniQaida || { letters: [], makharij: [], harakat: [], murakkabat: [], tajweed: [] };
  const sub = state.nooraniSub || 'letters';
  const bar = el('div', { class: 'seg-bar' }, [
    ['letters', `হরফ (${toBn(nq.letters.length)})`],
    ['makharij', `মাখরাজ (${toBn(nq.makharij.length)})`],
    ['harakat', `হরকত (${toBn(nq.harakat.length)})`],
    ['tajweed', `তাজবীদ (${toBn(nq.tajweed.length)})`],
  ].map(([id, label]) => el('button', {
    class: `seg-btn ${sub === id ? 'active' : ''}`,
    type: 'button',
    text: label,
    onclick: () => { state.nooraniSub = id; rerender(); },
  })));

  if (sub === 'letters') {
    return [bar, el('div', { class: 'asma-grid' }, nq.letters.map((l) =>
      el('div', { class: 'asma-tile' }, [
        el('div', { class: 'asma-ar', style: 'font-size:2rem', text: l.arabic }),
        el('div', { class: 'asma-bn', text: l.nameBn }),
        el('div', { class: 'asma-mean', text: l.makhrajBn || '' }),
      ]),
    ))];
  }
  if (sub === 'makharij') {
    return [bar, el('div', { class: 'stack-list' }, nq.makharij.map((m) =>
      el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('span', { class: 'badge-tag cyan', text: `মাখরাজ #${toBn(m.number)} · ${m.zoneBn || ''}` }),
        el('h3', { class: 'item-title', style: 'margin-top:5px', text: m.letters || '' }),
        el('p', { class: 'item-desc', text: m.descriptionBn || m.detailBn || '' }),
      ]),
    ))];
  }
  const lessons = sub === 'harakat' ? [...nq.harakat, ...nq.murakkabat] : nq.tajweed;
  return [bar, el('div', { class: 'stack-list' }, lessons.map((c) =>
    el('div', { class: 'item-card', style: 'cursor:default' }, [
      el('span', { class: 'badge-tag', text: c.badgeBn || c.takhtiBn || 'তখতি' }),
      el('h3', { class: 'item-title', style: 'margin-top:5px', text: c.titleBn || '' }),
      c.arabicSample ? el('div', { class: 'arabic-block', text: c.arabicSample }) : null,
      el('p', { class: 'item-desc', text: c.ruleBn || c.explanationBn || '' }),
    ]),
  ))];
}

function renderDailySunnah({ el, state, rerender, toBn }) {
  const items = state.data.dailySunnah || [];
  const doneIds = new Set(readJsonList('qs_sunnah_done'));
  const summary = el('section', { class: 'card' }, [
    el('div', { class: 'card-header' }, [
      el('h3', { class: 'card-title', text: 'দৈনিক সুন্নাহ আমল' }),
      el('span', { class: 'badge-tag emerald', text: `সম্পন্ন: ${toBn(doneIds.size)}/${toBn(items.length)}` }),
    ]),
    el('button', {
      class: 'btn btn-soft',
      type: 'button',
      text: 'আজকের চেকলিস্ট রিসেট',
      onclick: () => { localStorage.setItem('qs_sunnah_done', '[]'); rerender(); },
    }),
  ]);
  const list = el('div', { class: 'stack-list' }, items.map((s) => {
    const isDone = doneIds.has(s.id);
    return el('div', {
      class: 'item-card',
      style: isDone ? 'border-color:#10b981;opacity:0.88' : '',
      onclick: () => {
        if (doneIds.has(s.id)) doneIds.delete(s.id);
        else doneIds.add(s.id);
        localStorage.setItem('qs_sunnah_done', JSON.stringify([...doneIds]));
        rerender();
      },
    }, [
      el('div', { class: 'item-top' }, [
        el('span', { class: `badge-tag ${isDone ? 'emerald' : ''}`, text: `${isDone ? '✓ ' : ''}${s.timeSlotBn}` }),
        el('span', { class: 'card-sub', text: s.reference || '' }),
      ]),
      el('h3', { class: 'item-title', text: s.titleBn }),
      s.arabic ? el('div', { class: 'arabic-block', text: s.arabic }) : null,
      el('p', { class: 'item-desc', text: s.meaningBn || s.actionBn || '' }),
    ]);
  }));
  return [summary, list];
}

function renderNamazGuide({ el }) {
  return [
    el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'ওযুর সহজ ধাপসমূহ' }),
      el('ul', { class: 'policy-list' }, WUDU_STEPS.map((s) => el('li', { text: s }))),
    ]),
    el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'পাঁচ ওয়াক্ত নামাজের রাকাত তালিকা' }),
      el('div', { class: 'stack-list' }, RAKAT_TABLE.map((r) =>
        el('div', { class: 'audit-row', style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px' }, [
          el('strong', { text: r.name }),
          el('span', { text: `ফরজ: ${r.fard} · সুন্নাত: ${r.sunnah}${r.witr !== '-' ? ' · বিতর: ' + r.witr : ''}` }),
        ]),
      )),
    ]),
    el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', style: 'margin-bottom:8px', text: 'জানাজা নামাজের সংক্ষিপ্ত পদ্ধতি' }),
      el('ul', { class: 'policy-list' }, [
        el('li', { text: '১ম তাকবীর: সানা পাঠ করা।' }),
        el('li', { text: '২য় তাকবীর: দরূদে ইবরাহীম পাঠ করা।' }),
        el('li', { text: '৩য় তাকবীর: মৃত ব্যক্তির জন্য জানাজার দোয়া পাঠ করা।' }),
        el('li', { text: '৪র্থ তাকবীর: ডান ও বাম দিকে সালাম ফিরিয়ে শেষ করা।' }),
      ]),
      el('div', { class: 'arabic-block', text: 'اللَّهُمَّ اغْفِرْ لِحَيِّنَا وَمَيِّتِنَا وَشَاهِدِنَا وَغَائِبِنَا' }),
      el('p', { class: 'card-sub', text: 'হে আল্লাহ! আমাদের জীবিত ও মৃত, উপস্থিত ও অনুপস্থিত সকলকে ক্ষমা করুন।' }),
    ]),
  ];
}

function renderBabyNames({ el, state, rerender, toBn }) {
  const bn = state.data.babyNames || { names: [], forbiddenRules: [] };
  const filter = state.nameGender || 'all';
  const query = (state.nameQuery || '').trim().toLowerCase();
  const bar = el('div', { class: 'seg-bar' }, [
    ['all', `সব (${toBn(bn.names.length)})`],
    ['boy', 'ছেলের নাম'],
    ['girl', 'মেয়ের নাম'],
    ['rules', `নিষেধাজ্ঞা (${toBn(bn.forbiddenRules.length)})`],
  ].map(([id, label]) => el('button', {
    class: `seg-btn ${filter === id ? 'active' : ''}`,
    type: 'button',
    text: label,
    onclick: () => { state.nameGender = id; rerender(); },
  })));

  if (filter === 'rules') {
    return [bar, el('div', { class: 'stack-list' }, bn.forbiddenRules.map((r) =>
      el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('span', { class: `badge-tag ${r.severity === 'haram' ? 'danger' : 'amber'}`, text: r.severity }),
        el('h3', { class: 'item-title', style: 'margin-top:5px', text: r.titleBn }),
        r.arabicProof ? el('div', { class: 'arabic-block', text: r.arabicProof }) : null,
        el('p', { class: 'item-desc', text: r.logicBn || '' }),
      ]),
    ))];
  }

  const search = el('input', {
    class: 'search-input',
    type: 'search',
    value: state.nameQuery || '',
    placeholder: 'নাম বা অর্থ খুঁজুন...',
    oninput: (e) => { state.nameQuery = e.target.value; rerender(); },
  });
  const list = bn.names.filter((n) => {
    const g = String(n.gender || '').toLowerCase();
    if (filter === 'boy' && !g.includes('boy') && !g.includes('male') && !g.includes('ছেলে')) return false;
    if (filter === 'girl' && !g.includes('girl') && !g.includes('female') && !g.includes('মেয়ে')) return false;
    if (!query) return true;
    return `${n.bnName} ${n.enName || ''} ${n.meaningBn} ${n.arabic}`.toLowerCase().includes(query);
  });
  return [bar, search, el('div', { class: 'asma-grid' }, list.slice(0, 120).map((n) =>
    el('div', { class: 'asma-tile' }, [
      el('div', { class: 'asma-ar', text: n.arabic }),
      el('div', { class: 'asma-bn', text: n.bnName }),
      el('div', { class: 'asma-mean', text: n.meaningBn }),
    ]),
  ))];
}

function renderFamilySunnah({ el, state, rerender }) {
  const fs = state.data.familySunnah || { namingRules: [], preBirth: [], postBirth: [], marital: [] };
  const sub = state.familySub || 'namingRules';
  const bar = el('div', { class: 'seg-bar' }, [
    ['namingRules', 'নামকরণ নীতি'],
    ['preBirth', 'জন্ম-পূর্ব'],
    ['postBirth', 'জন্ম-পরবর্তী'],
    ['marital', 'দাম্পত্য সুন্নাহ'],
  ].map(([id, label]) => el('button', {
    class: `seg-btn ${sub === id ? 'active' : ''}`,
    type: 'button',
    text: label,
    onclick: () => { state.familySub = id; rerender(); },
  })));
  const items = fs[sub] || [];
  return [bar, el('div', { class: 'stack-list' }, items.map((i) =>
    el('div', { class: 'item-card', style: 'cursor:default' }, [
      el('span', { class: 'badge-tag emerald', text: i.reference || i.stage || 'সুন্নাহ' }),
      el('h3', { class: 'item-title', style: 'margin-top:5px', text: i.titleBn }),
      i.arabic ? el('div', { class: 'arabic-block', text: i.arabic }) : null,
      el('p', { class: 'item-desc', text: i.quranHadithBn || '' }),
      i.actionTipBn ? el('div', { class: 'quote-box', text: i.actionTipBn }) : null,
    ]),
  ))];
}

function renderShirkBidah({ el, state, rerender }) {
  const items = state.data.shirkBidah || [];
  const cat = state.shirkCat || 'all';
  const bar = el('div', { class: 'seg-bar' }, [
    ['all', 'সব'],
    ['tawheed', 'তাওহীদ'],
    ['shirk', 'শিরক'],
    ['bidah', 'বিদআত'],
    ['tawbah', 'তাওবাহ'],
  ].map(([id, label]) => el('button', {
    class: `seg-btn ${cat === id ? 'active' : ''}`,
    type: 'button',
    text: label,
    onclick: () => { state.shirkCat = id; rerender(); },
  })));
  const filtered = cat === 'all' ? items : items.filter((i) => i.category === cat);
  return [bar, el('div', { class: 'stack-list' }, filtered.map((i) =>
    el('div', { class: 'item-card', style: 'cursor:default' }, [
      el('div', { class: 'item-top' }, [
        el('span', { class: 'badge-tag amber', text: i.badgeBn || i.category }),
        el('span', { class: 'card-sub', text: i.reference || '' }),
      ]),
      el('h3', { class: 'item-title', text: i.titleBn }),
      i.arabicProof ? el('div', { class: 'arabic-block', text: i.arabicProof }) : null,
      el('p', { class: 'item-desc', text: i.explanationBn || i.proofMeaningBn || '' }),
      i.sunnahActionBn ? el('div', { class: 'quote-box', text: `আমল: ${i.sunnahActionBn}` }) : null,
    ]),
  ))];
}

function renderMadhhab({ el, state }) {
  const topics = (state.data.madhhabGuide && state.data.madhhabGuide.topics) || [];
  return [
    el('div', { class: 'honest-note', text: 'চার ইমাম ও সকল প্রামাণ্য ফিকহি মতামতের প্রতি পূর্ণ শ্রদ্ধা বজায় রাখা ক্বালবে সালীমের নীতি।' }),
    el('div', { class: 'stack-list' }, topics.map((t) =>
      el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('span', { class: 'badge-tag indigo', text: t.categoryBn || 'ফিকহ' }),
        el('h3', { class: 'item-title', style: 'margin-top:5px', text: t.titleBn }),
        el('p', { class: 'item-desc', text: t.subtitleBn || '' }),
        t.sharedNoteBn ? el('div', { class: 'quote-box', text: t.sharedNoteBn }) : null,
      ]),
    )),
  ];
}

function renderKhutbah({ el, state, openReader }) {
  const items = state.data.akhiratKhutbah || [];
  return [
    el('div', { class: 'stack-list' }, items.map((k) =>
      el('div', {
        class: 'item-card',
        onclick: () => openReader(k.stageBn || 'আখিরাত খুতবা', k.titleBn, [
          k.arabicKhutbah ? el('div', { class: 'arabic-block', text: k.arabicKhutbah }) : null,
          k.arabicMeaningBn ? el('p', { class: 'card-sub', text: k.arabicMeaningBn }) : null,
          el('p', { text: k.bayanBn || '' }),
          k.reflectionBn ? el('div', { class: 'quote-box', text: `আত্মপর্যালোচনা: ${k.reflectionBn}` }) : null,
          k.duaBn ? el('p', { style: 'font-weight:700', text: `দোয়া: ${k.duaBn}` }) : null,
          k.refsBn ? el('p', { class: 'card-sub', text: `সূত্র: ${k.refsBn}` }) : null,
        ]),
      }, [
        el('span', { class: 'badge-tag violet', text: k.stageBn || 'খুতবা' }),
        el('h3', { class: 'item-title', style: 'margin-top:5px', text: k.titleBn }),
        el('p', { class: 'item-desc', text: k.subtitleBn || '' }),
      ]),
    )),
  ];
}

function renderDiary({ el, rerender }) {
  const entries = readJsonList('qs_dua_diary');
  const noteInput = el('textarea', { class: 'field-textarea', placeholder: 'আপনার ব্যক্তিগত দোয়া, তাওবাহ বা কৃতজ্ঞতার নোট লিখুন (শুধু আপনার ফোনেই থাকবে)...' });
  return [
    el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', style: 'margin-bottom:6px', text: 'ব্যক্তিগত দোয়া ডায়েরি (১০০% গোপন)' }),
      el('p', { class: 'card-sub', style: 'margin-bottom:10px', text: 'কোনো নোট সার্ভারে পাঠানো হয় না; সম্পূর্ণ আপনার ডিভাইসে সংরক্ষিত থাকে।' }),
      noteInput,
      el('button', {
        class: 'btn btn-primary',
        type: 'button',
        text: 'নোট সংরক্ষণ করুন',
        onclick: () => {
          const text = noteInput.value.trim();
          if (!text) return;
          const next = [{ id: Date.now(), date: new Date().toLocaleDateString('bn-BD'), text }, ...entries].slice(0, 60);
          localStorage.setItem('qs_dua_diary', JSON.stringify(next));
          rerender();
        },
      }),
    ]),
    el('div', { class: 'stack-list' }, entries.map((e) =>
      el('div', { class: 'item-card', style: 'cursor:default' }, [
        el('div', { class: 'item-top' }, [
          el('span', { class: 'badge-tag emerald', text: e.date }),
          el('button', {
            class: 'btn btn-soft',
            style: 'padding:4px 10px;font-size:0.74rem',
            type: 'button',
            text: 'মুছুন',
            onclick: () => {
              localStorage.setItem('qs_dua_diary', JSON.stringify(entries.filter((x) => x.id !== e.id)));
              rerender();
            },
          }),
        ]),
        el('p', { style: 'margin:4px 0 0;line-height:1.6', text: e.text }),
      ]),
    )),
  ];
}


function renderIslamicTables({ el, state }) {
  const tables = state.data.islamicTables || [];
  const reminders = state.data.dailyReminders || [];
  const buildTable = (headers, rows) =>
    el('div', { class: 'qs-table-wrap' }, [
      el('table', { class: 'qs-table' }, [
        el('thead', {}, [el('tr', {}, headers.map((h) => el('th', { text: h })))]),
        el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c) => el('td', { text: c }))))),
      ]),
    ]);

  const nodes = [
    el('section', { class: 'card' }, [
      el('div', { class: 'card-header' }, [
        el('h3', { class: 'card-title', text: 'ইসলামী টেবিল ও দৈনিক রিমাইন্ডার' }),
        el('span', { class: 'badge-tag emerald', text: 'Rich Table View' }),
      ]),
      el('p', { class: 'item-desc', text: 'এক নজরে নামাজের রাকাত, গুরুত্বপূর্ণ হিজরি দিবস, যাকাত নিসাব, জ্ঞানভান্ডার পরিসংখ্যান ও দৈনিক আমলের টেবিল।' }),
    ]),
  ];

  for (const t of tables) {
    nodes.push(el('section', { class: 'card' }, [
      el('h3', { class: 'card-title', text: t.title }),
      t.subtitle ? el('p', { class: 'card-sub', text: t.subtitle }) : null,
      buildTable(t.headers || [], t.rows || []),
      t.quote ? el('div', { class: 'quote-box', text: t.quote }) : null,
    ]));
  }
  for (const r of reminders) {
    nodes.push(el('section', { class: 'card' }, [
      el('span', { class: 'badge-tag', text: r.slot }),
      el('h3', { class: 'card-title', style: 'margin-top:6px', text: r.title }),
      buildTable(r.headers || [], r.rows || []),
      r.quote ? el('div', { class: 'quote-box', text: r.quote }) : null,
    ]));
  }
  return nodes;
}
