/**
 * Telegram Bot command & callback dispatcher for @QalbeSalimOfficialBot.
 * - Uses Telegram Bot API 9.4+ colored buttons (style: primary=Blue, success=Green, danger=Red)
 * - Delivers FULL multi-paragraph Stories, Long Articles, and Akhirah Khutbahs via clean chunking
 * - Enforces Primary Owner, Secondary Owner & Supervisor RBAC strictly on the backend
 */

import {
  PERMISSIONS,
  hasPermission,
  isOwnerRole,
  resolveRole,
  roleDisplayName,
  canAttemptOwnerPromotion,
} from './rbac.js';
import { DAILY_REMINDERS, ISLAMIC_TABLES, buildRichPostHtml } from './postFormatter.js';

const MAX_CHUNK = 3750;

function splitLongText(rawText, maxLen = MAX_CHUNK) {
  const text = String(rawText || '').trim();
  if (!text) return [''];
  if (text.length <= maxLen) return [text];

  const chunks = [];
  const paragraphs = text.split(/\n\n+/);
  let current = '';

  for (const para of paragraphs) {
    if ((current ? current.length + 2 : 0) + para.length <= maxLen) {
      current = current ? `${current}\n\n${para}` : para;
      continue;
    }
    if (current) {
      chunks.push(current);
      current = '';
    }
    if (para.length <= maxLen) {
      current = para;
      continue;
    }
    let rem = para;
    while (rem.length > maxLen) {
      let cut = rem.lastIndexOf('\n', maxLen);
      if (cut < Math.floor(maxLen * 0.5)) cut = rem.lastIndexOf(' ', maxLen);
      if (cut < Math.floor(maxLen * 0.4)) cut = maxLen;
      chunks.push(rem.slice(0, cut).trim());
      rem = rem.slice(cut).trim();
    }
    current = rem;
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text.slice(0, maxLen)];
}

/**
 * Colored inline keyboard (Telegram Bot API 9.4+: primary=Blue, success=Green, danger=Red).
 */
function mainKeyboard(webAppUrl, extraRow = null) {
  const rows = [];
  if (extraRow && extraRow.length) {
    rows.push(extraRow);
  }
  rows.push([
    {
      text: '🕌 Qalbe Salim মিনি অ্যাপ খুলুন',
      web_app: { url: webAppUrl },
      style: 'success',
    },
  ]);
  rows.push([
    { text: '📖 কুরআন', callback_data: 'pub:quran', style: 'primary' },
    { text: '📜 হাদিস', callback_data: 'pub:hadith', style: 'success' },
  ]);
  rows.push([
    { text: '🤲 দোয়া ও মুনাজাত', callback_data: 'pub:dua', style: 'success' },
    { text: '✨ আসমাউল হুসনা', callback_data: 'pub:asma', style: 'primary' },
  ]);
  rows.push([
    { text: '📚 বিস্তারিত গল্প', callback_data: 'pub:story', style: 'primary' },
    { text: '📰 দীর্ঘ প্রবন্ধ', callback_data: 'pub:article', style: 'success' },
  ]);
  rows.push([
    { text: '🌅 আখিরাত ও খুতবা', callback_data: 'pub:akhirah', style: 'primary' },
    { text: '🛡️ নীতিমালা', callback_data: 'pub:policies', style: 'success' },
  ]);
  rows.push([
    { text: '📋 ইসলামী টেবিল', callback_data: 'pub:table', style: 'success' },
    { text: '⏰ রিমাইন্ডার পোস্ট', callback_data: 'pub:reminder', style: 'primary' },
  ]);
  return { inline_keyboard: rows };
}

function adminKeyboard(role) {
  const rows = [
    [
      { text: '📊 পরিসংখ্যান', callback_data: 'admin:stats', style: 'primary' },
      { text: '🧾 অডিট লগ', callback_data: 'admin:audit', style: 'success' },
    ],
  ];
  if (isOwnerRole(role)) {
    rows.push([
      { text: '👥 Owner স্ট্যাটাস', callback_data: 'admin:owners', style: 'success' },
      { text: '🛠 মেইনটেন্যান্স ON/OFF', callback_data: 'admin:toggle_maintenance', style: 'danger' },
    ]);
    rows.push([
      { text: '📢 চ্যানেলে রিমাইন্ডার পোস্ট', callback_data: 'admin:publish_reminder', style: 'success' },
      { text: '📝 পেন্ডিং ড্রাফট', callback_data: 'admin:drafts', style: 'primary' },
    ]);
  }
  return { inline_keyboard: rows };
}

function parseCommand(rawText) {
  const t = String(rawText || '').trim();
  if (!t.startsWith('/')) return '';
  const first = t.split(/\s+/)[0].toLowerCase();
  return first.split('@')[0];
}

function dayIndex(len) {
  if (!len) return 0;
  return Math.floor(Date.now() / 86400000) % len;
}

export function createBotDispatcher({ config, store, audit, state, client }) {
  async function sendRich(chatId, text, replyMarkup, parseMode = '') {
    const chunks = splitLongText(text);
    for (let i = 0; i < chunks.length; i++) {
      const isLast = i === chunks.length - 1;
      await client.sendMessage(chatId, chunks[i], { ...(parseMode ? { parse_mode: parseMode } : {}), ...(isLast && replyMarkup ? { reply_markup: replyMarkup } : {}) });
    }
  }

  function buildDailyPayload(kind, requestedIdx = null) {
    const qh = store.getCollection('quran_hadith') || {};
    const asma = store.getCollection('asmaul_husna') || [];
    const munajat = store.getCollection('munajat') || [];
    const stories = store.getCollection('stories') || [];
    const articlesObj = store.getCollection('articles') || {};
    const articles = Array.isArray(articlesObj.items) ? articlesObj.items : [];
    const khutbahs = store.getCollection('akhirat_khutbah') || [];
    const akhirah = store.getCollection('akhirah') || {};
    const journey = Array.isArray(akhirah.journey) ? akhirah.journey : [];

    const pickIdx = (arr) => {
      if (!arr.length) return 0;
      if (Number.isInteger(requestedIdx) && requestedIdx >= 0) return requestedIdx % arr.length;
      return dayIndex(arr.length);
    };

    if (kind === 'quran') {
      const arr = qh.quranAyats || [];
      if (!arr.length) return { text: 'কুরআনের আয়াত এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(arr);
      const a = arr[idx];
      return {
        text: [
          `📖 ${a.surah} (${idx + 1}/${arr.length})`,
          '',
          a.arabic,
          a.pronunciation ? `\nউচ্চারণ: ${a.pronunciation}` : '',
          `\nঅর্থ: ${a.meaningBn}`,
          a.lessonBn ? `\nশিক্ষা: ${a.lessonBn}` : '',
        ].filter(Boolean).join('\n'),
        extraRow: [
          { text: 'আরেকটি আয়াত →', callback_data: `pub:quran_next:${(idx + 1) % arr.length}`, style: 'primary' },
        ],
      };
    }

    if (kind === 'hadith') {
      const arr = qh.sahihHadiths || [];
      if (!arr.length) return { text: 'হাদিস এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(arr);
      const h = arr[idx];
      return {
        text: [
          `📜 ${h.titleBn} (${idx + 1}/${arr.length})`,
          h.arabic ? `\n${h.arabic}` : '',
          `\n${h.textBn}`,
          `\nসূত্র: ${h.source}`,
          '\n(সূত্র সংকলিত · পূর্ণাঙ্গ আলেম রিভিউ প্রক্রিয়াধীন)',
        ].filter(Boolean).join('\n'),
        extraRow: [
          { text: 'আরেকটি হাদিস →', callback_data: `pub:hadith_next:${(idx + 1) % arr.length}`, style: 'success' },
        ],
      };
    }

    if (kind === 'dua') {
      const arr = munajat.length ? munajat : (qh.essentialDuas || []);
      if (!arr.length) return { text: 'দোয়া এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(arr);
      const d = arr[idx];
      return {
        text: [
          `🤲 ${d.titleBn} (${idx + 1}/${arr.length})`,
          d.subtitleBn ? d.subtitleBn : '',
          d.arabic ? `\n${d.arabic}` : '',
          d.pronunciationBn || d.pronunciation ? `\nউচ্চারণ: ${d.pronunciationBn || d.pronunciation}` : '',
          `\nঅর্থ: ${d.meaningBn}`,
          d.occasionBn ? `\nকখন পড়বেন: ${d.occasionBn}` : '',
          d.referenceBn || d.source ? `\nসূত্র: ${d.referenceBn || d.source}` : '',
        ].filter(Boolean).join('\n'),
        extraRow: [
          { text: 'আরেকটি দোয়া →', callback_data: `pub:dua_next:${(idx + 1) % arr.length}`, style: 'success' },
        ],
      };
    }

    if (kind === 'asma') {
      if (!asma.length) return { text: 'আসমাউল হুসনা এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(asma);
      const n = asma[idx];
      return {
        text: [
          `✨ আসমাউল হুসনা #${n.number} (${idx + 1}/${asma.length})`,
          '',
          `${n.arabic}`,
          `নাম: ${n.bnName}`,
          `অর্থ: ${n.meaningBn}`,
        ].join('\n'),
        extraRow: [
          { text: 'পরবর্তী নাম →', callback_data: `pub:asma_next:${(idx + 1) % asma.length}`, style: 'primary' },
        ],
      };
    }

    if (kind === 'story') {
      if (!stories.length) return { text: 'গল্প এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(stories);
      const s = stories[idx];
      const parts = [
        `📚 ${s.titleBn} (${idx + 1}/${stories.length})`,
        s.categoryLabelBn ? `বিভাগ: ${s.categoryLabelBn}` : '',
        s.subtitleBn ? s.subtitleBn : '',
        s.arabicQuote ? `\n${s.arabicQuote}` : '',
        s.arabicMeaningBn ? `অর্থ: ${s.arabicMeaningBn}` : '',
        s.bodyBn ? `\n${String(s.bodyBn).trim()}` : '',
        s.lessonBn ? `\n💡 শিক্ষা: ${s.lessonBn}` : '',
        s.sourceBn ? `\n📖 সূত্র: ${s.sourceBn}` : '',
      ].filter(Boolean);
      return {
        text: parts.join('\n'),
        extraRow: [
          { text: 'আরেকটি বিস্তারিত গল্প →', callback_data: `pub:story_next:${(idx + 1) % stories.length}`, style: 'primary' },
          { text: 'দীর্ঘ প্রবন্ধ →', callback_data: 'pub:article', style: 'success' },
        ],
      };
    }

    if (kind === 'article') {
      if (!articles.length) return { text: 'প্রবন্ধ এখন উপলব্ধ নয়।', extraRow: null };
      const idx = pickIdx(articles);
      const ar = articles[idx];
      const sections = [
        `📰 ${ar.titleBn} (${idx + 1}/${articles.length})`,
        ar.subtitleBn ? `${ar.subtitleBn}` : '',
        `🕰️ ${ar.eraBn || ''} · 📍 ${ar.locationBn || ''} · পাঠকাল: ${ar.readMinutes || 5} মিনিট`,
        '⚠️ সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ',
        ar.introductionBn ? `\n${ar.introductionBn}` : '',
        ar.historicalContextBn ? `\n📌 ঐতিহাসিক প্রেক্ষাপট:\n${ar.historicalContextBn}` : '',
      ];
      for (const ch of ar.chapters || []) {
        sections.push(`\n🔹 ${ch.titleBn || ''}\n${ch.bodyBn || ''}`);
      }
      if (ar.quranArabic) {
        sections.push(`\n📖 কুরআনের দলিল (${ar.quranSurahRef || ''}):\n${ar.quranArabic}`);
        if (ar.quranPronunciationBn) sections.push(`উচ্চারণ: ${ar.quranPronunciationBn}`);
        if (ar.quranTranslationBn) sections.push(`অর্থ: ${ar.quranTranslationBn}`);
      }
      if (ar.hadithTextBn) {
        sections.push(`\n📜 হাদিসের দলিল (${ar.hadithBookRef || ''}):\n${ar.hadithTextBn}`);
      }
      if (ar.modernApplicationBn) {
        sections.push(`\n🌱 আধুনিক জীবনে প্রয়োগ:\n${ar.modernApplicationBn}`);
      }
      if (ar.conclusionBn) {
        sections.push(`\n✅ উপসংহার:\n${ar.conclusionBn}`);
      }
      if (ar.reflectionQuestionBn) {
        sections.push(`\n🤔 আত্মপর্যালোচনা: ${ar.reflectionQuestionBn}`);
      }
      return {
        text: sections.filter(Boolean).join('\n'),
        extraRow: [
          { text: 'পরবর্তী দীর্ঘ প্রবন্ধ →', callback_data: `pub:article_next:${(idx + 1) % articles.length}`, style: 'success' },
        ],
      };
    }

    if (kind === 'akhirah') {
      if (khutbahs.length) {
        const idx = pickIdx(khutbahs);
        const k = khutbahs[idx];
        const parts = [
          `🌅 ${k.titleBn} (${idx + 1}/${khutbahs.length})`,
          k.stageBn ? `ধাপ: ${k.stageBn}` : '',
          k.subtitleBn ? k.subtitleBn : '',
          k.arabicKhutbah ? `\n${k.arabicKhutbah}` : '',
          k.arabicMeaningBn ? `অর্থ: ${k.arabicMeaningBn}` : '',
          k.bayanBn ? `\n${k.bayanBn}` : '',
          k.reflectionBn ? `\n🤔 আত্মপর্যালোচনা: ${k.reflectionBn}` : '',
          k.duaBn ? `\n🤲 দোয়া: ${k.duaBn}` : '',
          k.refsBn ? `\n📖 সূত্র: ${k.refsBn}` : '',
        ].filter(Boolean);
        return {
          text: parts.join('\n'),
          extraRow: [
            { text: 'পরবর্তী খুতবা →', callback_data: `pub:akhirah_next:${(idx + 1) % khutbahs.length}`, style: 'primary' },
          ],
        };
      }
      if (journey.length) {
        const idx = pickIdx(journey);
        const j = journey[idx];
        return {
          text: [
            `🌅 ${j.titleBn}`,
            j.subtitleBn || '',
            `\n${j.introductionBn || ''}`,
            j.quranArabic ? `\n${j.quranArabic}\n${j.quranTranslationBn || ''}` : '',
          ].filter(Boolean).join('\n'),
          extraRow: [
            { text: 'পরবর্তী অধ্যায় →', callback_data: `pub:akhirah_next:${(idx + 1) % journey.length}`, style: 'primary' },
          ],
        };
      }
      return { text: 'আখিরাত কনটেন্ট এখন উপলব্ধ নয়।', extraRow: null };
    }


    if (kind === 'table') {
      const idx = pickIdx(ISLAMIC_TABLES);
      const t = ISLAMIC_TABLES[idx];
      return {
        html: true,
        text: buildRichPostHtml(t),
        extraRow: [
          { text: 'পরবর্তী টেবিল →', callback_data: `pub:table_next:${(idx + 1) % ISLAMIC_TABLES.length}`, style: 'primary' },
          { text: '⏰ রিমাইন্ডার', callback_data: 'pub:reminder', style: 'success' },
        ],
      };
    }

    if (kind === 'reminder') {
      const idx = pickIdx(DAILY_REMINDERS);
      const r = DAILY_REMINDERS[idx];
      return {
        html: true,
        text: buildRichPostHtml({ title: r.title, subtitle: r.slot, headers: r.headers, rows: r.rows, quote: r.quote, footer: r.footer }),
        extraRow: [
          { text: 'পরবর্তী রিমাইন্ডার →', callback_data: `pub:reminder_next:${(idx + 1) % DAILY_REMINDERS.length}`, style: 'success' },
          { text: '📋 টেবিল', callback_data: 'pub:table', style: 'primary' },
        ],
      };
    }

    if (kind === 'policies') {
      return { text: policiesText(), extraRow: null };
    }

    return { text: 'ক্বালবে সালীম মিনি অ্যাপে সব বিস্তারিত কনটেন্ট পাবেন।', extraRow: null };
  }

  function policiesText() {
    const m = store.getManifest();
    return [
      '🛡️ ক্বালবে সালীম — নীতিমালা ও স্বচ্ছতা',
      '',
      '১. বিজ্ঞাপনমুক্ত ও ট্র্যাকারমুক্ত ইসলামী প্ল্যাটফর্ম।',
      '২. কুরআন, সহীহ হাদিস ও প্রামাণ্য উৎস সংকলিত; অনিশ্চিত বা অপেক্ষমাণ রিভিউ স্পষ্টভাবে চিহ্নিত।',
      '৩. Bot Token ও Owner/Supervisor ID কখনোই Frontend বা পাবলিক কোডে প্রকাশ করা হয় না।',
      '৪. সকল অ্যাডমিন অ্যাকশন Backend-এ ভূমিকা যাচাই করে অডিট লগে সংরক্ষিত হয়।',
      '৫. উন্মুক্ত উৎস (GNU GPL-3.0)।',
      '',
      `যোগাযোগ: ${m.supportEmail || 'alorpoth.family@gmail.com'}`,
      `চ্যানেল: ${m.telegramChannelUrl || 'https://t.me/QalbeSalimOfficial'}`,
    ].join('\n');
  }

  function statsText() {
    const c = store.getManifest().counts || {};
    return [
      '📊 ক্বালবে সালীম পরিসংখ্যান',
      `• সূরা: ${c.surahs ?? 0} | আয়াত: ${c.quranAyats ?? 0} | হাদিস: ${c.hadiths ?? 0}`,
      `• গল্প: ${c.stories ?? 0} | প্রবন্ধ: ${c.articles ?? 0} | আখিরাত খুতবা: ${c.akhiratKhutbah ?? 0}`,
      `• দোয়া ও মুনাজাত: ${(c.duas ?? 0) + (c.munajat ?? 0)} | আসমাউল হুসনা: ${c.asmaulHusna ?? 0}`,
      `• আজান: ${c.azanTracks ?? 0} | শিশুর নাম: ${c.babyNames ?? 0} | নূরানী হরফ: ${c.nooraniLetters ?? 0}`,
      `• দৈনিক সুন্নাহ: ${c.dailySunnah ?? 0} | তাওহীদ/শিরক: ${c.shirkBidah ?? 0} | কুইজ: ${c.quizQuestions ?? 0}`,
      `• মেইনটেন্যান্স মোড: ${state.maintenanceMode ? 'চালু (ON)' : 'বন্ধ (OFF)'}`,
      `• সংশোধন ফ্ল্যাগ: ${state.flags.length}টি`,
    ].join('\n');
  }

  async function handleUpdate(update) {
    if (!update || typeof update !== 'object') return { handled: false };

    if (update.message && update.message.chat) {
      const msg = update.message;
      const chatId = msg.chat.id;
      const fromId = msg.from?.id;
      const role = resolveRole(fromId, config);
      const cmd = parseCommand(msg.text);

      if (cmd === '/start') {
        const welcome = [
          'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ',
          'আসসালামু আলাইকুম! ক্বালবে সালীম (@QalbeSalimOfficialBot)-এ স্বাগতম।',
          '',
          'এখানে আপনি পাবেন পূর্ণাঙ্গ কুরআন, সহীহ হাদিস, বিস্তারিত ইসলামী গল্প, দীর্ঘ জ্ঞানভান্ডার প্রবন্ধ, আখিরাত খুতবা, আজান, কিবলা, যাকাত, নূরানী কায়েদা, শিশুর নাম ও কুইজ।',
          '',
          'নিচের রঙিন বাটনগুলো ব্যবহার করুন অথবা মিনি অ্যাপ খুলুন:',
        ].join('\n');
        await client.sendMessage(chatId, welcome, {
          reply_markup: mainKeyboard(config.webAppUrl),
        });
        return { handled: true, command: cmd, role };
      }

      if (['/quran', '/hadith', '/dua', '/asma', '/story', '/article', '/akhirah', '/table', '/reminder', '/policies'].includes(cmd)) {
        const key = cmd.slice(1);
        const payload = buildDailyPayload(key);
        await sendRich(chatId, payload.text, mainKeyboard(config.webAppUrl, payload.extraRow), payload.html ? 'HTML' : '');
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/help') {
        await client.sendMessage(
          chatId,
          [
            '📌 কমান্ড তালিকা:',
            '/start — মূল মেনু ও মিনি অ্যাপ',
            '/quran — কুরআনের আয়াত ও শিক্ষা',
            '/hadith — সহীহ হাদিস ও সূত্র',
            '/dua — দোয়া ও মুনাজাত',
            '/asma — আসমাউল হুসনা',
            '/story — সম্পূর্ণ বিস্তারিত ইসলামী গল্প',
            '/article — দীর্ঘ জ্ঞানভান্ডার প্রবন্ধ',
            '/akhirah — আখিরাত খুতবা ও স্মরণ',
            '/table — নামাজ, রমজান ও যাকাত টেবিল',
            '/reminder — আজকের আমল রিমাইন্ডার',
            '/policies — নীতিমালা ও গোপনীয়তা',
            '',
            '(অ্যাডমিন কমান্ড শুধু অনুমোদিত Owner ও Supervisor-দের জন্য।)',
          ].join('\n'),
          { reply_markup: mainKeyboard(config.webAppUrl) },
        );
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/admin') {
        if (!hasPermission(role, PERMISSIONS.VIEW_ADMIN_PANEL)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'admin_panel', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ দুঃখিত, এই অ্যাডমিন প্যানেলটি কেবল অনুমোদিত Owner ও Supervisor-দের জন্য।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'admin_panel', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(
          chatId,
          `🔐 প্রশাসনিক প্যানেল\nভূমিকা: ${roleDisplayName(role)}\n${statsText()}`,
          { reply_markup: adminKeyboard(role) },
        );
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/stats') {
        if (!hasPermission(role, PERMISSIONS.VIEW_STATS)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ আপনার এই তথ্যের অনুমতি নেই।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(chatId, statsText(), { reply_markup: adminKeyboard(role) });
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/audit') {
        const perm = isOwnerRole(role) ? PERMISSIONS.VIEW_FULL_AUDIT : PERMISSIONS.VIEW_SUPERVISOR_AUDIT;
        if (!hasPermission(role, perm)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ অডিট লগ দেখার অনুমতি আপনার নেই।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_command', outcome: 'ALLOWED' });
        const logs = audit.recentForRole(role, 10);
        const body = logs.length
          ? logs.map((l) => `• [${l.outcome}] ${l.actorRole} -> ${l.action}`).join('\n')
          : 'কোনো লগ নেই।';
        await client.sendMessage(chatId, `🧾 সাম্প্রতিক অডিট লগ:\n${body}`);
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/owners') {
        if (!hasPermission(role, PERMISSIONS.MANAGE_OWNERS)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'view_owners', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ এই তথ্য কেবল Owner-দের জন্য।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'view_owners', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(
          chatId,
          [
            '👥 প্রশাসনিক ভূমিকা (নিরাপত্তা-মাস্ককৃত):',
            `• Primary Owner: ${config.primaryOwnerId ? 'Configured ✅' : 'Missing ⚠️'}`,
            `• Secondary Owner: ${config.secondaryOwnerId ? 'Configured ✅' : 'Missing ⚠️'}`,
            `• Supervisors: ${config.supervisorIds.length} জন`,
            '',
            'Owner/Supervisor ID শুধুমাত্র সার্ভার Secrets থেকে নিয়ন্ত্রিত।',
          ].join('\n'),
        );
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/promote_owner') {
        const check = canAttemptOwnerPromotion(role, 'PRIMARY_OWNER');
        audit.record({
          actorId: fromId,
          actorRole: role,
          action: 'promote_owner_attempt',
          source: 'bot_command',
          outcome: 'DENIED',
          details: check.reason,
        });
        await client.sendMessage(
          chatId,
          '⛔ নিরাপত্তার কারণে Bot থেকে কাউকে Owner পদে উন্নীত করা যাবে না। Owner ID কেবল সার্ভার Secrets-এ পরিবর্তনযোগ্য।',
        );
        return { handled: true, command: cmd, role, denied: true };
      }

      if (cmd === '/broadcast') {
        if (!hasPermission(role, PERMISSIONS.SEND_BROADCAST)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'broadcast', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ ব্রডকাস্ট কেবল অনুমোদিত Owner করতে পারবেন।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'broadcast_dry_run', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(chatId, 'ℹ️ নিরাপত্তা নীতি অনুযায়ী ব্রডকাস্ট এখন Dry-Run মোডে আছে; সরাসরি গ্রাহক তালিকা সংরক্ষণ করা হয় না (Privacy-First)।');
        return { handled: true, command: cmd, role };
      }


      if (cmd === '/draft') {
        if (!hasPermission(role, PERMISSIONS.SUBMIT_DRAFT)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'submit_draft', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ ড্রাফট জমা দেওয়ার অনুমতি কেবল Owner ও Supervisor-দের জন্য।');
          return { handled: true, command: cmd, role, denied: true };
        }
        const draftBody = String(msg.text || '').replace(/^\S+\s*/, '').trim().slice(0, 2000);
        if (!draftBody) {
          await client.sendMessage(chatId, 'ব্যবহারবিধি: /draft আপনার পোস্টের লেখা লিখুন');
          return { handled: true, command: cmd, role };
        }
        const drafts = Array.isArray(state.drafts) ? state.drafts : (state.drafts = []);
        const draft = { id: `drf_${Date.now()}`, createdAt: new Date().toISOString(), authorRole: role, title: 'Bot Draft', body: draftBody, headers: [], rows: [], quote: '', status: 'pending' };
        drafts.push(draft);
        audit.record({ actorId: fromId, actorRole: role, action: 'submit_draft', source: 'bot_command', outcome: 'ALLOWED', target: draft.id });
        await client.sendMessage(chatId, `✅ ড্রাফট সংরক্ষিত হয়েছে (ID: ${draft.id})। Owner অনুমোদনের পর চ্যানেলে প্রকাশিত হবে।`);
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/post') {
        if (!hasPermission(role, PERMISSIONS.PUBLISH_CHANNEL)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'publish_channel', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ চ্যানেলে সরাসরি পোস্ট কেবল Primary বা Secondary Owner করতে পারবেন।');
          return { handled: true, command: cmd, role, denied: true };
        }
        const postBody = String(msg.text || '').replace(/^\S+\s*/, '').trim().slice(0, 3200);
        if (!postBody) {
          await client.sendMessage(chatId, 'ব্যবহারবিধি: /post শিরোনাম | মূল লেখা (অথবা Mini App অ্যাডমিন প্যানেলের Rich Post Composer ব্যবহার করুন)');
          return { handled: true, command: cmd, role };
        }
        const [maybeTitle, ...rest] = postBody.split('|');
        const html = buildRichPostHtml({
          title: rest.length ? maybeTitle.trim() : '📢 ক্বালবে সালীম বার্তা',
          body: rest.length ? rest.join('|').trim() : postBody,
          footer: 'ক্বালবে সালীম · @QalbeSalimOfficialBot',
        });
        try {
          await client.sendMessage(config.channelId, html, {
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [[{ text: '🕌 Mini App খুলুন', web_app: { url: config.webAppUrl }, style: 'success' }]] },
          });
          audit.record({ actorId: fromId, actorRole: role, action: 'publish_channel', source: 'bot_command', outcome: 'ALLOWED', target: config.channelId });
          await client.sendMessage(chatId, `✅ পোস্টটি সরাসরি ${config.channelId} চ্যানেলে প্রকাশিত হয়েছে!`);
        } catch (err) {
          audit.record({ actorId: fromId, actorRole: role, action: 'publish_channel', source: 'bot_command', outcome: 'DENIED', details: err.message });
          await client.sendMessage(chatId, `⚠️ চ্যানেলে পোস্ট করা যায়নি। নিশ্চিত করুন @QalbeSalimOfficialBot চ্যানেল (${config.channelId})-এ Admin হিসেবে যুক্ত আছে (Post Messages অনুমতিসহ)।`);
        }
        return { handled: true, command: cmd, role };
      }

      await client.sendMessage(chatId, 'কমান্ড দেখতে /help লিখুন অথবা নিচের রঙিন বাটনে চাপুন।', {
        reply_markup: mainKeyboard(config.webAppUrl),
      });
      return { handled: true, command: 'fallback', role };
    }

    if (update.callback_query) {
      const cb = update.callback_query;
      const fromId = cb.from?.id;
      const chatId = cb.message?.chat?.id;
      const data = String(cb.data || '');
      const role = resolveRole(fromId, config);

      if (data.startsWith('pub:')) {
        const raw = data.slice(4);
        let kind = raw;
        let idx = null;
        if (raw.includes('_next:')) {
          const [kPart, idxPart] = raw.split('_next:');
          kind = kPart;
          const parsed = Number.parseInt(idxPart, 10);
          if (Number.isInteger(parsed) && parsed >= 0) idx = parsed;
        }
        await client.answerCallbackQuery(cb.id);
        const payload = buildDailyPayload(kind, idx);
        await sendRich(chatId, payload.text, mainKeyboard(config.webAppUrl, payload.extraRow), payload.html ? 'HTML' : '');
        return { handled: true, callback: data, role };
      }

      if (data.startsWith('admin:')) {
        const act = data.slice(6);
        if (act === 'stats') {
          if (!hasPermission(role, PERMISSIONS.VIEW_STATS)) {
            audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'অননুমোদিত!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_callback', outcome: 'ALLOWED' });
          await client.answerCallbackQuery(cb.id);
          await client.sendMessage(chatId, statsText(), { reply_markup: adminKeyboard(role) });
          return { handled: true, callback: data, role };
        }
        if (act === 'audit') {
          const perm = isOwnerRole(role) ? PERMISSIONS.VIEW_FULL_AUDIT : PERMISSIONS.VIEW_SUPERVISOR_AUDIT;
          if (!hasPermission(role, perm)) {
            audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'অননুমোদিত!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_callback', outcome: 'ALLOWED' });
          await client.answerCallbackQuery(cb.id);
          const logs = audit.recentForRole(role, 8);
          const body = logs.length
            ? logs.map((l) => `• [${l.outcome}] ${l.actorRole} -> ${l.action}`).join('\n')
            : 'কোনো লগ নেই।';
          await client.sendMessage(chatId, `🧾 সাম্প্রতিক অডিট লগ:\n${body}`);
          return { handled: true, callback: data, role };
        }
        if (act === 'owners') {
          if (!hasPermission(role, PERMISSIONS.MANAGE_OWNERS)) {
            audit.record({ actorId: fromId, actorRole: role, action: 'view_owners', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'শুধুমাত্র Owner-দের জন্য!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          audit.record({ actorId: fromId, actorRole: role, action: 'view_owners', source: 'bot_callback', outcome: 'ALLOWED' });
          await client.answerCallbackQuery(cb.id);
          await client.sendMessage(
            chatId,
            `👥 Primary Owner: ${config.primaryOwnerId ? '✅' : '⚠️'} | Secondary Owner: ${config.secondaryOwnerId ? '✅' : '⚠️'} | Supervisors: ${config.supervisorIds.length}`,
          );
          return { handled: true, callback: data, role };
        }
        if (act === 'toggle_maintenance') {
          if (!hasPermission(role, PERMISSIONS.TOGGLE_MAINTENANCE)) {
            audit.record({ actorId: fromId, actorRole: role, action: 'toggle_maintenance', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'শুধুমাত্র Owner পরিবর্তন করতে পারবেন!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          state.maintenanceMode = !state.maintenanceMode;
          audit.record({
            actorId: fromId,
            actorRole: role,
            action: 'toggle_maintenance',
            source: 'bot_callback',
            outcome: 'ALLOWED',
            details: `maintenanceMode=${state.maintenanceMode}`,
          });
          await client.answerCallbackQuery(cb.id, `মেইনটেন্যান্স: ${state.maintenanceMode ? 'ON' : 'OFF'}`);
          await client.sendMessage(chatId, `🛠 মেইনটেন্যান্স মোড এখন: ${state.maintenanceMode ? 'চালু (ON)' : 'বন্ধ (OFF)'}`);
          return { handled: true, callback: data, role };
        }
      }


        if (act === 'drafts') {
          if (!hasPermission(role, PERMISSIONS.VIEW_ADMIN_PANEL)) {
            await client.answerCallbackQuery(cb.id, 'অননুমোদিত!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          const list = (state.drafts || []).filter((d) => d.status === 'pending').slice(-8);
          await client.answerCallbackQuery(cb.id);
          await client.sendMessage(
            chatId,
            list.length
              ? '📝 পেন্ডিং ড্রাফট:\n' + list.map((d) => `• ${d.id} (${d.authorRole}): ${(d.title || d.body).slice(0, 60)}`).join('\n')
              : 'কোনো পেন্ডিং ড্রাফট নেই।',
          );
          return { handled: true, callback: data, role };
        }
        if (act === 'publish_reminder') {
          if (!hasPermission(role, PERMISSIONS.PUBLISH_CHANNEL)) {
            audit.record({ actorId: fromId, actorRole: role, action: 'publish_reminder', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'শুধুমাত্র Owner পোস্ট করতে পারবেন!', true);
            return { handled: true, callback: data, role, denied: true };
          }
          const r = DAILY_REMINDERS[dayIndex(DAILY_REMINDERS.length)];
          const html = buildRichPostHtml({ title: r.title, subtitle: r.slot, headers: r.headers, rows: r.rows, quote: r.quote, footer: r.footer });
          try {
            await client.sendMessage(config.channelId, html, {
              parse_mode: 'HTML',
              reply_markup: { inline_keyboard: [[{ text: '🕌 Qalbe Salim খুলুন', web_app: { url: config.webAppUrl }, style: 'success' }]] },
            });
            audit.record({ actorId: fromId, actorRole: role, action: 'publish_reminder', source: 'bot_callback', outcome: 'ALLOWED', target: config.channelId });
            await client.answerCallbackQuery(cb.id, 'চ্যানেলে পোস্ট হয়েছে!');
            await client.sendMessage(chatId, `✅ আজকের রিমাইন্ডার টেবিল ${config.channelId}-এ প্রকাশিত হয়েছে!`);
          } catch {
            audit.record({ actorId: fromId, actorRole: role, action: 'publish_reminder', source: 'bot_callback', outcome: 'DENIED' });
            await client.answerCallbackQuery(cb.id, 'বটকে চ্যানেলে Admin করুন!', true);
          }
          return { handled: true, callback: data, role };
        }

      await client.answerCallbackQuery(cb.id);
      return { handled: false, callback: data, role };
    }

    return { handled: false };
  }

  return { handleUpdate };
}
