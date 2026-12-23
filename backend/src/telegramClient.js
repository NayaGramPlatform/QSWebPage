/**
 * Minimal zero-dependency Telegram Bot API HTTPS client.
 * Never logs or exposes the bot token in errors or return values.
 */

import { redactSecrets } from './config.js';

export class TelegramClient {
  constructor(botToken) {
    this.botToken = typeof botToken === 'string' ? botToken.trim() : '';
  }

  get configured() {
    return this.botToken.length >= 20;
  }

  async call(method, payload = {}) {
    if (!this.configured) {
      throw new Error('TELEGRAM_BOT_TOKEN_NOT_CONFIGURED');
    }
    if (!/^[A-Za-z0-9_]{2,48}$/.test(method)) {
      throw new Error('INVALID_TELEGRAM_METHOD');
    }
    const url = `https://api.telegram.org/bot${this.botToken}/${method}`;
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(35000),
      });
    } catch (err) {
      throw new Error(`TELEGRAM_NETWORK_ERROR: ${redactSecrets(err?.message || err, this.botToken)}`);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error(`TELEGRAM_HTTP_${res.status}`);
    }
    if (!res.ok || !data?.ok) {
      const desc = redactSecrets(data?.description || `HTTP_${res.status}`, this.botToken);
      throw new Error(`TELEGRAM_API_ERROR: ${desc}`);
    }
    return data.result;
  }

  getMe() {
    return this.call('getMe');
  }

  sendMessage(chatId, text, extra = {}) {
    return this.call('sendMessage', {
      chat_id: chatId,
      text: String(text || '').slice(0, 4050),
      disable_web_page_preview: true,
      ...extra,
    });
  }

  answerCallbackQuery(callbackQueryId, text = '', showAlert = false) {
    return this.call('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      text: String(text || '').slice(0, 190),
      show_alert: Boolean(showAlert),
    });
  }

  setMyCommands(commands) {
    return this.call('setMyCommands', { commands });
  }

  setChatMenuButton(webAppUrl) {
    return this.call('setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: 'Qalbe Salim',
        web_app: { url: webAppUrl },
      },
    });
  }

  setWebhook(webhookUrl, secretToken) {
    return this.call('setWebhook', {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });
  }

  deleteWebhook(dropPendingUpdates = false) {
    return this.call('deleteWebhook', {
      drop_pending_updates: Boolean(dropPendingUpdates),
    });
  }

  getWebhookInfo() {
    return this.call('getWebhookInfo');
  }

  getUpdates(offset = 0, timeout = 25) {
    return this.call('getUpdates', {
      offset,
      timeout,
      allowed_updates: ['message', 'callback_query'],
    });
  }
}

export const PUBLIC_BOT_COMMANDS = Object.freeze([
  { command: 'start', description: 'ক্বালবে সালীম ও মিনি অ্যাপ খুলুন' },
  { command: 'quran', description: 'আজকের কুরআনের আয়াত ও শিক্ষা' },
  { command: 'hadith', description: 'বিশুদ্ধ হাদিস ও সূত্র' },
  { command: 'dua', description: 'প্রয়োজনীয় দোয়া ও মুনাজাত' },
  { command: 'asma', description: 'আল্লাহর সুন্দর নাম (আসমাউল হুসনা)' },
  { command: 'story', description: 'বিস্তারিত ইসলামিক গল্প ও জীবনী' },
  { command: 'article', description: 'দীর্ঘ জ্ঞানভান্ডার প্রবন্ধ পাঠ' },
  { command: 'akhirah', description: 'আখিরাত খুতবা ও আত্মশুদ্ধির স্মরণ' },
  { command: 'table', description: 'ইসলামী টেবিল (নামাজ, রমজান, যাকাত)' },
  { command: 'reminder', description: 'আজকের আমল ও রিমাইন্ডার পোস্ট' },
  { command: 'policies', description: 'প্লাটফর্ম নীতিমালা ও গোপনীয়তা' },
  { command: 'help', description: 'সকল কমান্ড ও ব্যবহারবিধি' },
]);
