# ক্বালবে সালীম — Official Telegram Bot & Mini App (`@QalbeSalimOfficialBot`)

Qalbe Salim (ক্বালবে সালীম — *জ্ঞান · ঈমান · প্রযুক্তি*)-এর অফিসিয়াল Telegram Bot, Telegram Mini App এবং তিন-স্তরের Backend RBAC সার্ভিস।

- **অফিসিয়াল বট**: [@QalbeSalimOfficialBot](https://t.me/QalbeSalimOfficialBot)
- **মিনি অ্যাপ (GitHub Pages)**: `https://nayagramplatform.github.io/QSWebPage/`
- **মূল Android অ্যাপ**: [Google Play Store](https://play.google.com/store/apps/details?id=org.nayagram.qalbesalim) · `v3.4.44 QS` (Build 45)
- **অফিসিয়াল চ্যানেল**: [Telegram](https://t.me/QalbeSalimOfficial) · [YouTube](https://youtube.com/@qalbesalimofficial)
- **যোগাযোগ**: `alorpoth.family@gmail.com`
- **লাইসেন্স**: GNU GPL-3.0

## সংরক্ষিত জ্ঞানভান্ডার (`public/data/`)
মূল `QalbeSalim` রিপোজিটরি থেকে সরাসরি রপ্তানিকৃত প্রামাণ্য ডেটা:
- **১৮টি** পূর্ণাঙ্গ সূরা (`surahs.json`)
- **৪১টি** নির্বাচিত আয়াত, **৬১টি** সহীহ হাদিস, **১২টি** কুরআনের মিরাকেল, **২৮টি** মাসনূন জিকির ও **৮টি** গুরুত্বপূর্ণ দোয়া (`quran_hadith.json`)
- **৯৯টি** আসমাউল হুসনা (`asmaul_husna.json`)
- **৭০টি** ইসলামী গল্প ও জীবনী (`stories.json`)
- **৭টি** আখিরাত সফর ও **৮টি** আখিরাত বিশ্বকোষ অধ্যায় (`akhirah.json`)
- **৭টি** জ্ঞানভান্ডার প্রবন্ধ (`articles.json`)
- **১৮টি** মুনাজাত ও দোয়া (`munajat.json`)
- **১২৫টি** ইসলামী কুইজ প্রশ্ন (`quiz.json`)
- **১৭টি** প্রামাণ্য উৎস (`sources.json`)

> **সম্পাদনাগত স্বচ্ছতা নীতি**: যেসব প্রবন্ধ বা অধ্যায়ে পূর্ণাঙ্গ আলেম রিভিউ এখনো অপেক্ষমাণ, সেগুলোকে স্পষ্টভাবে “সূত্র সংকলিত · আলেমের রিভিউ অপেক্ষমাণ” হিসেবে চিহ্নিত রাখা হয়েছে।

## তিন-স্তরের ভূমিকা ও নিরাপত্তা (Backend RBAC)
সমস্ত অনুমতি strictly Backend-এ যাচাই করা হয় (কেবল Frontend বাটন লুকানোর ওপর নির্ভর করা হয় না):

| ক্ষমতা | Primary Owner | Secondary Owner | Supervisor | সাধারণ ব্যবহারকারী |
|---|:---:|:---:|:---:|:---:|
| কুরআন, হাদিস, গল্প, আখিরাত, কুইজ, নীতিমালা | হ্যাঁ | হ্যাঁ | হ্যাঁ | হ্যাঁ |
| অ্যাডমিন প্যানেল ও পরিসংখ্যান | হ্যাঁ | হ্যাঁ | হ্যাঁ | না |
| সংশোধন ফ্ল্যাগ জমা | হ্যাঁ | হ্যাঁ | হ্যাঁ | না |
| অডিট লগ | পূর্ণ লগ | পূর্ণ লগ | সীমিত লগ | না |
| মেইনটেন্যান্স মোড পরিবর্তন | হ্যাঁ | হ্যাঁ | না | না |
| Owner ভূমিকা পর্যবেক্ষণ | হ্যাঁ | হ্যাঁ | না | না |
| Bot/API থেকে Owner পদে উন্নীতকরণ | নিষিদ্ধ | নিষিদ্ধ | নিষিদ্ধ | নিষিদ্ধ |

## বিদ্যমান GitHub Secrets (শুধুমাত্র নাম)
নতুন Secret তৈরি বা নাম পরিবর্তন করা হয়নি; Backend নিচের চারটি Secret শুধুমাত্র `process.env` থেকে পড়ে:
1. `QALBE_SALIM_BOT_TOKEN`
2. `QALBE_SALIM_OWNER_ID`
3. `QALBE_SALIM_OWNER_ID_2`
4. `QALBE_SALIM_SUPERVISOR_IDS`

## চালানোর নির্দেশনা (Zero External Dependencies — Node.js 20+)
```bash
# সিনট্যাক্স ও স্বয়ংক্রিয় নিরাপত্তা পরীক্ষা
npm run check
npm test

# HTTP সার্ভার + Mini App + RBAC API চালু
npm start

# Bot কমান্ড ও Mini App Menu Button সিঙ্ক
npm run bot:sync

# 24/7 Long Polling মোড (একটি হোস্টেড সার্ভার বা VPS-এ চালানোর জন্য)
npm run bot:poll
```

> **গুরুত্বপূর্ণ নোট**: GitHub Pages শুধুমাত্র স্থির Mini App (`public/`) হোস্ট করে। ২৪/৭ `/start` রিপ্লাই, Webhook এবং সার্ভার-সাইড Admin API সচল রাখতে Node.js Backend (`npm start` বা `npm run bot:poll`) একটি নিরাপদ হোস্টিং সার্ভারে চালিয়ে রাখতে হবে এবং Webhook ব্যবহারের ক্ষেত্রে `TELEGRAM_WEBHOOK_SECRET` সেট করতে হবে।

## Railway 24/7 Deployment Guide (`BOT_MODE=webhook`)
1. [Railway](https://railway.app)-তে লগইন করে **New Project → Deploy from GitHub repo** নির্বাচন করুন এবং `NayaGramPlatform/QSWebPage` যুক্ত করুন।
2. রিপোর `railway.json` ও `Dockerfile` স্বয়ংক্রিয়ভাবে শনাক্ত হবে:
   - **Builder**: `DOCKERFILE` (`node:20-alpine`, non-root `node` user)
   - **Start Command**: `npm start`
   - **Healthcheck Path**: `/api/health`
   - **Restart Policy**: `ON_FAILURE` (max 10 retries)
3. **Settings → Networking → Generate Domain** থেকে একটি HTTPS ডোমেইন (`https://<service>.up.railway.app`) তৈরি করুন।
4. **Variables** ট্যাবে নিচের Environment Variables যোগ করুন (কোনো আসল মান কোডে রাখবেন না):
   - `QALBE_SALIM_BOT_TOKEN`
   - `QALBE_SALIM_OWNER_ID`
   - `QALBE_SALIM_OWNER_ID_2`
   - `QALBE_SALIM_SUPERVISOR_IDS`
   - `TELEGRAM_WEBHOOK_SECRET` (এলোমেলো শক্তিশালী গোপন স্ট্রিং)
   - `BOT_MODE=webhook` *(একসঙ্গে Webhook ও Polling কখনো চালাবেন না!)*
   - `WEB_APP_URL=https://nayagramplatform.github.io/QSWebPage/`
   - `ALLOWED_ORIGINS=https://nayagramplatform.github.io,https://web.telegram.org,https://telegram.org`
5. *(ঐচ্ছিক স্থায়ী লগের জন্য)* Railway **Volume** মাউন্ট করে `RUNTIME_DIR=/app/data` সেট করুন, যাতে অডিট লগ ও সংশোধন ফ্ল্যাগ রিস্টার্টেও টিকে থাকে।
6. ডিপ্লয় সম্পন্ন হলে `https://<service>.up.railway.app/api/health` খুলে `"ok": true` ও `"webhookRegistered": true` যাচাই করুন এবং GitHub Pages Mini App-এর **নীতিমালা → Railway Backend API সংযোগ** কার্ডে আপনার HTTPS ডোমেইন বসিয়ে সংযুক্ত করুন (অথবা `public/config.js`-এ `apiBaseUrl` সেট করে পুনরায় ডিপ্লয় করুন)।
