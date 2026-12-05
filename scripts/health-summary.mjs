import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonUtf8 } from './lib/fs-utf8.mjs';
import { getTodayUtcDateStr } from './lib/history.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

function appendStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    fs.appendFileSync(summaryPath, markdown + '\n', 'utf8');
  }
}

async function run() {
  const args = process.argv.slice(2);
  const isCheckMode = args.includes('--check');
  const liveUrlIdx = args.indexOf('--verify-live');
  const liveUrl = liveUrlIdx >= 0 && args[liveUrlIdx + 1] ? args[liveUrlIdx + 1] : null;

  const config = readJsonUtf8(path.join(ROOT_DIR, 'site.config.json'));
  const stores = readJsonUtf8(path.join(DATA_DIR, 'stores.json'), []);
  const statusData = readJsonUtf8(path.join(DATA_DIR, 'store-status.json'), { stores: {} });
  const catalog = readJsonUtf8(path.join(DATA_DIR, 'catalog.json'), { stats: {}, products: [] });
  const ratesData = readJsonUtf8(path.join(DATA_DIR, 'rates.json'), { date: null });

  const enabledStores = stores.filter((s) => s.enabled !== false);
  const statusList = enabledStores.map((s) => statusData?.stores?.[s.id] || { id: s.id, name: s.name, status: 'pending', gloveProductCount: 0, usingBackup: false });

  const okStores = statusList.filter((s) => s.status === 'ok' && s.gloveProductCount > 0);
  const backupStores = statusList.filter((s) => s.usingBackup || s.status === 'cached');
  const failedStores = statusList.filter((s) => s.status === 'failed' || s.status === 'pending');
  const zeroProductNoBackup = statusList.filter((s) => !s.usingBackup && (s.gloveProductCount || 0) === 0);
  const degradedStores = statusList.filter((s) => s.status !== 'ok' || s.usingBackup || (s.gloveProductCount || 0) === 0);

  const todayUtc = getTodayUtcDateStr();
  const ratesAgeDays = ratesData?.date
    ? (Date.parse(`${todayUtc}T00:00:00Z`) - Date.parse(`${ratesData.date}T00:00:00Z`)) / 86400000
    : Infinity;

  if (!isCheckMode) {
    const md = [
      `### StrikingScout Collection Summary (${todayUtc})`,
      `- **Stores**: ${okStores.length} of ${enabledStores.length} OK · ${backupStores.length} on 72h backup · ${failedStores.length} failed`,
      `- **Catalog**: ${catalog?.stats?.totalProducts ?? 0} glove models · **${catalog?.stats?.comparedProducts ?? 0} truly compared (2+ stores in stock)**`,
      `- **ECB Rates**: \`${ratesData?.date || 'missing'}\` (${Number.isFinite(ratesAgeDays) ? `${ratesAgeDays.toFixed(0)}d old` : 'unknown'})`
    ].join('\n');
    console.log(md);
    appendStepSummary(md);
    return;
  }

  // Post-deploy check mode (§ 13 — never blocks deploy, alerts via exit code 1 if degraded)
  const alerts = [];

  if (degradedStores.length >= 4) {
    alerts.push(`${degradedStores.length} stores are failed, on 72h backup, or at 0 gloves (threshold: 4): ${degradedStores.map((s) => s.id).join(', ')}`);
  }

  if (zeroProductNoBackup.length >= 1) {
    alerts.push(`${zeroProductNoBackup.length} store(s) have 0 gloves without a 72h backup: ${zeroProductNoBackup.map((s) => s.id).join(', ')}`);
  }

  if (!Number.isFinite(ratesAgeDays) || ratesAgeDays > 4) {
    alerts.push(`ECB exchange rates in data/rates.json are stale (${ratesData?.date || 'missing'}, > 4 days old).`);
  }

  if (liveUrl) {
    let liveVerified = false;
    let lastLiveDiagnostic = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const sep = liveUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${liveUrl}${sep}_cb=${Date.now()}`, {
          headers: { 'User-Agent': 'StrikingScout-HealthCheck/1.0', 'Cache-Control': 'no-cache' }
        });
        if (!res.ok) {
          lastLiveDiagnostic = `Live URL ${liveUrl} returned HTTP ${res.status}.`;
        } else {
          const html = await res.text();
          const match = html.match(/data-build-date="(\d{4}-\d{2}-\d{2})"/);
          const liveDate = match ? match[1] : null;
          if (liveDate === todayUtc) {
            liveVerified = true;
            break;
          }
          lastLiveDiagnostic = `Live site build date (${liveDate || 'missing'}) does not match today UTC (${todayUtc}).`;
        }
      } catch (err) {
        lastLiveDiagnostic = `Could not reach live URL ${liveUrl}: ${err?.message || err}`;
      }
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
    if (!liveVerified) {
      alerts.push(lastLiveDiagnostic);
    }
  }

  if (alerts.length === 0) {
    const msg = `### Daily check: All good\n- Stores OK: ${okStores.length}/${enabledStores.length} · Compared models: ${catalog?.stats?.comparedProducts ?? 0} · Rates date: ${ratesData?.date}`;
    console.log(msg);
    appendStepSummary(msg);
    process.exit(0);
  } else {
    const msg = [
      `### Daily check: ACTION NEEDED (${alerts.length} alert${alerts.length === 1 ? '' : 's'})`,
      ...alerts.map((a) => `- ⚠️ ${a}`),
      `- Stores summary: ${okStores.length}/${enabledStores.length} OK · ${backupStores.length} backup · ${failedStores.length} failed · ${ config.siteName }`
    ].join('\n');
    console.error(msg);
    appendStepSummary(msg);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('[HealthCheck] Unexpected error:', err);
  process.exit(1);
});
