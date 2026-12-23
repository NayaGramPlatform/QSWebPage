/**
 * Command & callback handlers for @QalbeSalimOfficialBot.
 * Every administrative command and callback strictly checks caller's Telegram User ID
 * against backend RBAC (Primary Owner, Secondary Owner, Supervisor) and logs to Audit Log.
 */
import {
  PERMISSIONS,
  canAttemptOwnerPromotion,
  hasPermission,
  isAdminRole,
  isOwnerRole,
  resolveRole,
  roleDisplayName,
} from './rbac.js';

function mainKeyboard(webAppUrl) {
  return {
    inline_keyboard: [
      [{ text: '🕌 Qalbe Salim মিনি অ্যাপ খুলুন', web_app: { url: webAppUrl } }],
      [
        { text: '📖 কুরআন', callback_data: 'pub:quran' },
        { text: '📜 হাদিস', callback_data: 'pub:hadith' },
      ],
      [
        { text: '🤲 দোয়া', callback_data: 'pub:dua' },
        { text: '✨ আসমাউল হুসনা', callback_data: 'pub:asma' },
      ],
      [
        { text: '📚 গল্প ও জীবনী', callback_data: 'pub:story' },
        { text: '🌅 আখিরাত', callback_data: 'pub:akhirah' },
      ],
    ],
  };
}

function adminKeyboard(role) {
  const rows = [
    [
      { text: '📊 স্ট্যাটাস ও পরিসংখ্যান', callback_data: 'admin:stats' },
      { text: '🧾 অডিট লগ', callback_data: 'admin:audit' },
    ],
  ];
  if (isOwnerRole(role)) {
    rows.push([
      { text: '👥 ওনার ও সুপারভাইজার তথ্য', callback_data: 'admin:owners' },
      { text: '🛠 মেইনটেন্যান্স টগল', callback_data: 'admin:toggle_maintenance' },
    ]);
  }
  return { inline_keyboard: rows };
}

export function createBotDispatcher({ config, store, audit, state, client }) {
  function buildDailyText(kind) {
    const daily = store.getDailySelection();
    if (kind === 'quran' && daily.ayat) {
      const a = daily.ayat;
      return `📖 আজকের কুরআনের আয়াত (${a.surah})\n\n${a.arabic}\n\nঅর্থ: ${a.meaningBn}\n\nশিক্ষা: ${a.lessonBn || ''}`;
    }
    if (kind === 'hadith' && daily.hadith) {
      const h = daily.hadith;
      return `📜 বিশুদ্ধ হাদিস: ${h.titleBn}\n\n${h.arabic || ''}\n\n${h.textBn}\n\nসূত্র: ${h.source}`;
    }
    if (kind === 'dua' && daily.dua) {
      const d = daily.dua;
      return `🤲 ${d.titleBn}\n\n${d.arabic}\n\nউচ্চারণ: ${d.pronunciationBn || d.pronunciation || ''}\n\nঅর্থ: ${d.meaningBn}\n\nসূত্র: ${d.referenceBn || d.source || ''}`;
    }
    if (kind === 'asma' && daily.allahName) {
      const n = daily.allahName;
      return `✨ আসমাউল হুসনা (#${n.number})\n\n${n.arabic}\n${n.bnName}\n\nঅর্থ: ${n.meaningBn}`;
    }
    if (kind === 'story' && daily.story) {
      const s = daily.story;
      return `📚 ${s.titleBn}\n${s.subtitleBn || ''}\n\nশিক্ষা: ${s.lessonBn || ''}\n\nসূত্র: ${s.sourceBn || ''}\n\nসম্পূর্ণ পড়তে নিচের মিনি অ্যাপ খুলুন।`;
    }
    if (kind === 'akhirah') {
      const ak = store.getCollection('akhirah') || {};
      const ch = (ak.journey || [])[0];
      if (ch) {
        return `🌅 আখিরাতের স্মরণ: ${ch.titleBn}\n${ch.subtitleBn || ''}\n\n${ch.quranTranslationBn || ''}\n(${ch.quranSurahRef || ''})\n\nসম্পূর্ণ অধ্যায় পড়তে মিনি অ্যাপ খুলুন।`;
      }
    }
    return 'ক্বালবে সালীম মিনি অ্যাপ থেকে সম্পূর্ণ ইসলামিক জ্ঞান ভান্ডার দেখুন।';
  }

  function policiesText() {
    const m = store.getManifest();
    return [
      '🛡 Qalbe Salim — প্লাটফর্ম নীতিমালা',
      '',
      '১. বিশুদ্ধ সূত্র: প্রতিটি আয়াত, হাদিস ও তথ্য নির্ভরযোগ্য সূত্রসহ।',
      '২. সম্পাদনা সততা: ভুয়া "অনুমোদিত" ট্যাগ ব্যবহার করা হয় না।',
      '৩. গোপনীয়তা: কোনো বিজ্ঞাপন, ট্র্যাকার বা ব্যক্তিগত ডেটা বিক্রি নেই।',
      '৪. ওপেন সোর্স: GNU GPL-3.0 লাইসেন্সে চিরকাল ফ্রি।',
      '৫. সম্মান ও সংশোধন: সকল মাযহাবের প্রতি সম্মান; ভুল জানালে যাচাই করে সংশোধন।',
      '',
      `যোগাযোগ: ${m.supportEmail || 'alorpoth.family@gmail.com'}`,
    ].join('\n');
  }

  function statsText() {
    const c = store.getManifest().counts || {};
    return [
      '📊 Qalbe Salim Bot — স্ট্যাটাস',
      `• ভার্সন সোর্স: ${store.getManifest().sourceVersion || 'N/A'}`,
      `• মেইনটেন্যান্স মোড: ${state.maintenanceMode ? 'চালু (ON)' : 'বন্ধ (OFF)'}`,
      `• সূরা: ${c.surahs ?? 0} | আয়াত: ${c.quranAyats ?? 0} | হাদিস: ${c.hadiths ?? 0}`,
      `• গল্প: ${c.stories ?? 0} | প্রবন্ধ: ${c.articles ?? 0} | আখিরাত: ${(c.akhirahJourney ?? 0) + (c.akhirahEncyclopedia ?? 0)}`,
      `• আসমাউল হুসনা: ${c.asmaulHusna ?? 0} | মুনাজাত: ${c.munajat ?? 0} | কুইজ: ${c.quizQuestions ?? 0}`,
      `• সংশোধন নোট (Flags): ${state.flags.length}`,
    ].join('\n');
  }

  async function handleUpdate(update) {
    if (!update || typeof update !== 'object') return { handled: false };

    if (update.message && update.message.text) {
      const msg = update.message;
      const chatId = msg.chat?.id;
      const fromId = msg.from?.id;
      const rawText = String(msg.text || '').trim();
      const cmd = rawText.split(/\s+/)[0].split('@')[0].toLowerCase();
      const role = resolveRole(fromId, config);

      if (cmd === '/start') {
        await client.sendMessage(
          chatId,
          `আসসালামু আলাইকুম ওয়া রাহমাতুল্লাহ! 🌿\n\nQalbe Salim (ক্বালবে সালীম) — @QalbeSalimOfficialBot-এ স্বাগতম।\n\nএখান থেকে কুরআন, সহিহ হাদিস, ইসলামিক গল্প, আখিরাত, আসমাউল হুসনা, দোয়া এবং মিনি অ্যাপ সরাসরি ব্যবহার করতে পারবেন।`,
          { reply_markup: mainKeyboard(config.webAppUrl) },
        );
        return { handled: true, command: cmd, role };
      }

      if (['/quran', '/hadith', '/dua', '/asma', '/story', '/akhirah'].includes(cmd)) {
        const key = cmd.slice(1);
        await client.sendMessage(chatId, buildDailyText(key), {
          reply_markup: mainKeyboard(config.webAppUrl),
        });
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/policies') {
        await client.sendMessage(chatId, policiesText(), {
          reply_markup: mainKeyboard(config.webAppUrl),
        });
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/help') {
        let txt = [
          '📚 Qalbe Salim কমান্ডসমূহ:',
          '/start — স্বাগতম ও মিনি অ্যাপ',
          '/quran — আজকের কুরআনের আয়াত',
          '/hadith — বিশুদ্ধ হাদিস',
          '/dua — দোয়া ও মুনাজাত',
          '/asma — আসমাউল হুসনা',
          '/story — ইসলামিক গল্প ও জীবনী',
          '/akhirah — আখিরাতের স্মরণ',
          '/policies — নীতিমালা ও গোপনীয়তা',
        ].join('\n');
        if (isAdminRole(role)) {
          txt += `\n\n🔐 Admin (${roleDisplayName(role)}):\n/admin — অ্যাডমিন প্যানেল\n/stats — পরিসংখ্যান\n/audit — অডিট লগ`;
        }
        await client.sendMessage(chatId, txt);
        return { handled: true, command: cmd, role };
      }

      // ===== STRICTLY BACKEND-VERIFIED ADMIN COMMANDS =====
      if (cmd === '/admin') {
        if (!hasPermission(role, PERMISSIONS.VIEW_ADMIN_PANEL)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'admin_panel', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ এই কমান্ডটি কেবল অনুমোদিত Owner ও Supervisor-দের জন্য সংরক্ষিত।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'admin_panel', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(
          chatId,
          `🔐 Qalbe Salim Admin Panel\nআপনার পরিচয়: ${roleDisplayName(role)}\nমেইনটেন্যান্স: ${state.maintenanceMode ? 'চালু' : 'বন্ধ'}`,
          { reply_markup: adminKeyboard(role) },
        );
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/stats') {
        if (!hasPermission(role, PERMISSIONS.VIEW_STATS)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ অননুমোদিত অনুরোধ।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'view_stats', source: 'bot_command', outcome: 'ALLOWED' });
        await client.sendMessage(chatId, statsText());
        return { handled: true, command: cmd, role };
      }

      if (cmd === '/audit') {
        const perm = isOwnerRole(role) ? PERMISSIONS.VIEW_FULL_AUDIT : PERMISSIONS.VIEW_SUPERVISOR_AUDIT;
        if (!hasPermission(role, perm)) {
          audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_command', outcome: 'DENIED' });
          await client.sendMessage(chatId, '⛔ অননুমোদিত অনুরোধ।');
          return { handled: true, command: cmd, role, denied: true };
        }
        audit.record({ actorId: fromId, actorRole: role, action: 'view_audit', source: 'bot_command', outcome: 'ALLOWED' });
        const logs = audit.recentForRole(role, 8);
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
            'Owner/Supervisor ID শুধুমাত্র GitHub Secrets থেকে নিয়ন্ত্রিত।',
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
          '⛔ নিরাপত্তার কারণে Bot থেকে কাউকে Owner পদে উন্নীত করা যাবে না। Owner ID কেবল GitHub Secrets-এ পরিবর্তনযোগ্য।',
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

      // Unknown non-command text -> helpful prompt
      await client.sendMessage(chatId, 'কমান্ড দেখতে /help লিখুন অথবা নিচের বাটনে Qalbe Salim মিনি অ্যাপ খুলুন।', {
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
        const kind = data.slice(4);
        await client.answerCallbackQuery(cb.id);
        await client.sendMessage(chatId, buildDailyText(kind), {
          reply_markup: mainKeyboard(config.webAppUrl),
        });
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
          await client.sendMessage(chatId, statsText());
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

      await client.answerCallbackQuery(cb.id);
      return { handled: false, callback: data, role };
    }

    return { handled: false };
  }

  return { handleUpdate };
}
