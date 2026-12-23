/**
 * CLI runner for @QalbeSalimOfficialBot:
 *   node backend/src/botRunner.js --sync   -> Verifies token & syncs bot commands + Mini App menu button
 *   node backend/src/botRunner.js --poll   -> Long-polls Telegram updates using backend RBAC
 * Never prints bot token or raw owner/supervisor IDs to stdout/stderr.
 */
import { AuditLogger } from './auditLog.js';
import { createBotDispatcher } from './botHandlers.js';
import { loadConfig, redactSecrets } from './config.js';
import { ContentStore } from './contentStore.js';
import { PUBLIC_BOT_COMMANDS, TelegramClient } from './telegramClient.js';

const mode = process.argv[2] || '--sync';
const config = loadConfig();

if (!config.botToken) {
  process.stderr.write('QALBE_SALIM_BOT_TOKEN is not set in environment. Aborting safely.\n');
  process.exit(1);
}

const client = new TelegramClient(config.botToken);

async function syncBot() {
  const me = await client.getMe();
  process.stdout.write(`Bot verified: @${me.username || 'unknown'} (id_present: ${Boolean(me.id)})\n`);
  await client.setMyCommands([...PUBLIC_BOT_COMMANDS]);
  process.stdout.write(`Synced ${PUBLIC_BOT_COMMANDS.length} public commands.\n`);
  if (config.webAppUrl && config.webAppUrl.startsWith('https://')) {
    await client.setChatMenuButton(config.webAppUrl);
    process.stdout.write(`Updated Mini App menu button -> ${config.webAppUrl}\n`);
  }
  process.stdout.write(
    `RBAC configured: primaryOwner=${Boolean(config.primaryOwnerId)}, secondaryOwner=${Boolean(config.secondaryOwnerId)}, supervisors=${config.supervisorIds.length}\n`,
  );
}

async function pollLoop() {
  const store = new ContentStore(config.dataDir);
  const audit = new AuditLogger(config.runtimeDir, config.botToken);
  const state = { startedAt: new Date().toISOString(), maintenanceMode: false, flags: [] };
  const dispatcher = createBotDispatcher({ config, store, audit, state, client });
  let offset = 0;
  process.stdout.write('Qalbe Salim Bot polling started.\n');
  while (true) {
    try {
      const updates = await client.getUpdates(offset, 25);
      for (const u of updates) {
        offset = Math.max(offset, (u.update_id || 0) + 1);
        await dispatcher.handleUpdate(u);
      }
    } catch (err) {
      process.stderr.write(`Polling error: ${redactSecrets(err?.message || err, config.botToken)}\n`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

try {
  if (mode === '--poll') {
    await pollLoop();
  } else {
    await syncBot();
  }
} catch (err) {
  process.stderr.write(`Bot runner failed: ${redactSecrets(err?.message || err, config.botToken)}\n`);
  process.exit(1);
}
