/**
 * Safe Telegram HTML rich-post & aligned table formatter.
 * Telegram Bot API's sendMessage(parse_mode: 'HTML') supports <b>, <i>, <code>, <pre>,
 * <blockquote>, and <blockquote expandable>, NOT HTML <table> tags.
 * All dynamic text is escaped strictly to prevent broken entities or markup injection.
 */

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Formats rows into a clean, aligned monospaced table inside Telegram <pre>...</pre>.
 */
export function formatAlignedTable(headers, rows, maxColWidth = 22) {
  const safeHeaders = headers.map((h) => String(h ?? '').trim());
  const safeRows = rows.map((r) => safeHeaders.map((_, i) => String(r[i] ?? '').trim()));

  const widths = safeHeaders.map((h, i) => {
    const widest = Math.max(h.length, ...safeRows.map((r) => r[i].length), 3);
    return Math.min(widest, maxColWidth);
  });

  const pad = (text, w) => {
    const s = String(text ?? '');
    const clipped = s.length > w ? s.slice(0, Math.max(1, w - 1)) + '…' : s;
    return clipped + ' '.repeat(Math.max(0, w - clipped.length));
  };

  const sep = widths.map((w) => '─'.repeat(w)).join('─┼─');
  const headLine = safeHeaders.map((h, i) => pad(h, widths[i])).join(' │ ');
  const bodyLines = safeRows.map((r) => r.map((c, i) => pad(c, widths[i])).join(' │ '));

  return `<pre>${escapeHtml([headLine, sep, ...bodyLines].join('\n'))}</pre>`;
}

/**
 * Builds a rich Telegram HTML post from structured fields (title, tableRows, body, quote, footer).
 */
export function buildRichPostHtml({ title = '', subtitle = '', headers = [], rows = [], body = '', quote = '', footer = '' }) {
  const parts = [];
  if (title.trim()) {
    parts.push(`<b>${escapeHtml(title.trim())}</b>`);
  }
  if (subtitle.trim()) {
    parts.push(`<i>${escapeHtml(subtitle.trim())}</i>`);
  }
  if (Array.isArray(headers) && headers.length && Array.isArray(rows) && rows.length) {
    parts.push(formatAlignedTable(headers, rows));
  }
  if (body.trim()) {
    parts.push(escapeHtml(body.trim()));
  }
  if (quote.trim()) {
    parts.push(`<blockquote expandable>${escapeHtml(quote.trim())}</blockquote>`);
  }
  if (footer.trim()) {
    parts.push(`<code>${escapeHtml(footer.trim())}</code>`);
  }
  return parts.join('\n\n').slice(0, 4000);
}

export const ISLAMIC_TABLES = Object.freeze([
  {
    id: 'namaz_rakat',
    title: '🕌 পাঁচ ওয়াক্ত নামাজের রাকাত টেবিল',
    subtitle: 'ফরজ, সুন্নাত ও ওয়াজিব রাকাতের সংক্ষিপ্ত তালিকা',
    headers: ['ওয়াক্ত', 'ফরজ', 'সুন্নাত', 'বিতর'],
    rows: [
      ['Fajr (ফজর)', '2', '2 (আগে)', '-'],
      ['Dhuhr (যোহর)', '4', '4 আগে+2 পরে', '-'],
      ['Asr (আসর)', '4', '4 গাই.মু.', '-'],
      ['Maghrib', '3', '2 (পরে)', '-'],
      ['Isha (এশা)', '4', '2 (পরে)', '3 ওয়াজিব'],
      ['Jumuah', '2', '4 আগে+4 পরে', '-'],
    ],
    quote: 'রাসূলুল্লাহ (সা.) বলেছেন: “নামাজ মুমিনের মেরাজ এবং আল্লাহর সাথে সরাসরি সংযোগের মাধ্যম।” নিয়মিত পাঁচ ওয়াক্ত নামাজ আদায় করুন।',
    footer: 'ক্বালবে সালীম · @QalbeSalimOfficialBot',
  },
  {
    id: 'ramadan_days',
    title: '🌙 গুরুত্বপূর্ণ ইসলামী ও হিজরি দিবস টেবিল',
    subtitle: 'চন্দ্রদর্শনের ভিত্তিতে তারিখ ±১ দিন পরিবর্তিত হতে পারে',
    headers: ['হিজরি তারিখ', 'দিবস / মাস', 'প্রধান আমল'],
    rows: [
      ['1 Muharram', 'হিজরি নববর্ষ', 'আত্মপর্যালোচনা'],
      ['10 Muharram', 'আশুরা', 'নফল রোজা'],
      ['15 Shaban', 'মধ্য শাবান', 'ক্ষমা প্রার্থনা'],
      ['1 Ramadan', 'রমজান শুরু', 'সিয়াম ও কুরআন'],
      ['21-29 Ram.', 'লাইলাতুল কদর', 'বিজোড় রাত আমল'],
      ['1 Shawwal', 'ঈদুল ফিতর', 'ফিতরা ও সালাত'],
      ['9 Dhul Hij.', 'আরাফার দিন', 'নফল রোজা'],
      ['10 Dhul Hij.', 'ঈদুল আজহা', 'কুরবানি ও তাকবীর'],
    ],
    quote: '“যে ব্যক্তি ঈমান ও সওয়াবের আশায় রমজানের রোজা রাখে, তার পূর্ববর্তী গুনাহসমূহ ক্ষমা করে দেওয়া হয়।” (সহীহ বুখারী)',
    footer: 'সূত্র: সহীহ বুখারী ও মুসলিম · @QalbeSalimOfficialBot',
  },
  {
    id: 'zakat_guide',
    title: '💰 যাকাত ও নিসাব হিসাব টেবিল',
    subtitle: 'বছর পূর্ণ হলে নিট সম্পদের ২.৫% যাকাত ফরজ',
    headers: ['সম্পদের ধরন', 'নিসাব মানদণ্ড', 'যাকাতের হার'],
    rows: [
      ['সোনা (Gold)', '87.48 গ্রাম', '2.5%'],
      ['রুপা (Silver)', '612.36 গ্রাম', '2.5%'],
      ['নগদ ও ব্যাংক', 'নিসাব সমমূল্য', '2.5%'],
      ['ব্যবসায়িক পণ্য', 'নিসাব সমমূল্য', '2.5%'],
      ['পরিশোধযোগ্য ঋণ', 'মোট থেকে বাদ', '0%'],
    ],
    quote: 'সঠিক নিসাব ও মাসআলা জানতে আপনার স্থানীয় বিশ্বস্ত আলেম বা মুফতির সাথে পরামর্শ করুন। Mini App-এর যাকাত ক্যালকুলেটরে সহজেই হিসাব করুন।',
    footer: 'ক্বালবে সালীম · যাকাত গাইড',
  },
  {
    id: 'corpus_summary',
    title: '📚 ক্বালবে সালীম জ্ঞানভান্ডার টেবিল',
    subtitle: 'Android অ্যাপ (v3.4.44 QS) ও Mini App-এর সংরক্ষিত তথ্য',
    headers: ['বিভাগ', 'সংখ্যা', 'স্ট্যাটাস'],
    rows: [
      ['পূর্ণাঙ্গ সূরা', '18', 'উপলব্ধ ✅'],
      ['নির্বাচিত আয়াত', '41', 'উপলব্ধ ✅'],
      ['সহীহ হাদিস', '61', 'রিভিউ চলছে'],
      ['ইসলামী গল্প', '70', 'পূর্ণ পাঠ ✅'],
      ['দীর্ঘ প্রবন্ধ', '7', 'রিভিউ চলছে'],
      ['আখিরাত খুতবা', '8', 'পূর্ণ পাঠ ✅'],
      ['আজান ট্র্যাক', '14', 'অডিও সহ ✅'],
      ['শিশুর নাম', '144', 'উপলব্ধ ✅'],
      ['দৈনিক সুন্নাহ', '85', 'চেকলিস্ট ✅'],
      ['ইসলামী কুইজ', '125', 'ইন্টারঅ্যাক্টিভ'],
    ],
    quote: 'স্বচ্ছতা নীতি: যেসব অধ্যায়ে এখনো পূর্ণাঙ্গ আলেম রিভিউ সম্পন্ন হয়নি, সেগুলোকে স্পষ্টভাবে “রিভিউ অপেক্ষমাণ” হিসেবে চিহ্নিত রাখা হয়েছে।',
    footer: 'GNU GPL-3.0 · Zero Ads · Zero Trackers',
  },
]);

export const DAILY_REMINDERS = Object.freeze([
  {
    slot: 'ফজর ও সকালের রিমাইন্ডার',
    title: '🌅 সকালের বরকতময় ৪টি সুন্নাহ আমল',
    headers: ['ক্রমিক', 'আমল', 'লক্ষ্য'],
    rows: [
      ['1', 'ফজর নামাজ', 'জামাতে/সময়মতো'],
      ['2', 'আয়াতুল কুরসি', '১ বার পাঠ'],
      ['3', 'সকালের জিকির', '৩ বার সূরা ইখলাস'],
      ['4', 'ইস্তিগফার', '১০০ বার'],
    ],
    quote: '“যে ব্যক্তি ফজরের নামাজ আদায় করে, সে আল্লাহর নিরাপত্তায় থাকে।” (সহীহ মুসলিম)',
    footer: 'আজকের আমল সম্পন্ন করে আলহামদুলিল্লাহ বলুন।',
  },
  {
    slot: 'যোহর ও দুপুরের রিমাইন্ডার',
    title: '☀️ দুপুরের ব্যস্ততায় আত্মশুদ্ধির চেকলিস্ট',
    headers: ['ক্রমিক', 'আমল', 'সুফল'],
    rows: [
      ['1', 'যোহর ৪+৪+২', 'দিনের প্রশান্তি'],
      ['2', 'হালাল রিজিক', 'দোয়ায় বরকত'],
      ['3', 'নরম ভাষা ও ক্ষমা', 'হৃদয়ের শান্তি'],
      ['4', '১টি ভালো কাজ', 'সদকায়ে জারিয়া'],
    ],
    quote: '“একটি ভালো কথাও সদকা।” (সহীহ বুখারী ও মুসলিম)',
    footer: 'অফিস বা কাজের মাঝেও আল্লাহকে স্মরণ করুন।',
  },
  {
    slot: 'মাগরিব ও সন্ধ্যার রিমাইন্ডার',
    title: '🌇 সন্ধ্যার সুরক্ষা ও শোকরের আমল',
    headers: ['ক্রমিক', 'আমল', 'লক্ষ্য'],
    rows: [
      ['1', 'মাগরিব সালাত', 'আউয়াল ওয়াক্ত'],
      ['2', 'সন্ধ্যার মাসনূন দোয়া', '৩ বার মুআওয়িজাত'],
      ['3', 'মা-বাবার জন্য দোয়া', 'হৃদয় থেকে'],
      ['4', 'দরূদ শরীফ', '১০+ বার'],
    ],
    quote: '“তোমরা সকাল-সন্ধ্যায় আল্লাহর তাসবীহ ও প্রশংসা করো।” (সূরা আহযাব)',
    footer: 'সন্ধ্যা হোক আপনার পরিবারের শান্তির সময়।',
  },
  {
    slot: 'এশা ও রাতের রিমাইন্ডার',
    title: '🌙 ঘুমানোর আগের নিরাপদ ৪টি সুন্নাহ',
    headers: ['ক্রমিক', 'আমল', 'লক্ষ্য'],
    rows: [
      ['1', 'এশা ও বিতর', 'সম্পন্ন করুন'],
      ['2', 'সূরা মূলক', 'কবরের সুরক্ষা'],
      ['3', 'তাসবিহে ফাতিমী', '৩৩/৩৩/৩৪ বার'],
      ['4', 'সবাইকে ক্ষমা ও তওবা', 'শান্ত ঘুম'],
    ],
    quote: 'ঘুমানোর আগে আন্তরিকভাবে বলুন: “হে আল্লাহ, আমি সকল মানুষকে ক্ষমা করে দিলাম; আপনিও আমাকে ক্ষমা করুন।”',
    footer: 'শুভ রজনী · @QalbeSalimOfficialBot',
  },
]);
