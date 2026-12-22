const SYNC_CHANNEL = ('BroadcastChannel' in window) ? new BroadcastChannel('rex_sadfok_v3_channel') : null;

const DEFAULT_DB = {
  v: 3,
  store: STORE_CONFIG.storeName,
  config: {
    phone: STORE_CONFIG.phone,
    pin: STORE_CONFIG.defaultPin,
    paymentText: STORE_CONFIG.paymentText,
    broadcast: '',
    couponsJ: '{"CR7":{"pct":10}}',
    binId: STORE_CONFIG.cloud.binId,
    accessKey: STORE_CONFIG.cloud.accessKey,
    masterKey: STORE_CONFIG.cloud.masterKey
  },
  products: [
    {
      id: 'prod-nf-1',
      title: 'حساب نتفليكس 4K - شهر كامل',
      desc: 'ملف خاص بجودة Ultra HD وتسليم فوري بعد التأكيد',
      price: 2.5,
      category: 'netflix',
      image: '',
      accounts: ['netflix-demo1@rex.com:Pass@101', 'netflix-demo2@rex.com:Pass@202']
    },
    {
      id: 'prod-ps-1',
      title: 'بلايستيشن بلس إكسترا - شهر',
      desc: 'اشتراك PS Plus Extra رسمي جاهز للتفعيل الفوري',
      price: 4.0,
      category: 'playstation',
      image: '',
      accounts: ['psn-demo1@rex.com:Play@303']
    }
  ],
  orders: [],
  reviews: []
};

function mergeDB(incoming) {
  const d = Object.assign({}, DEFAULT_DB, incoming || {});
  d.config = Object.assign({}, DEFAULT_DB.config, (incoming && incoming.config) || {});
  if (!d.config.binId) d.config.binId = STORE_CONFIG.cloud.binId;
  if (!d.config.accessKey) d.config.accessKey = STORE_CONFIG.cloud.accessKey;
  if (!d.config.masterKey) d.config.masterKey = STORE_CONFIG.cloud.masterKey;
  if (!Array.isArray(d.products)) d.products = [];
  if (!Array.isArray(d.orders)) d.orders = [];
  if (!Array.isArray(d.reviews)) d.reviews = [];
  return d;
}

function loadLocalDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.db);
    if (raw) return mergeDB(JSON.parse(raw));
  } catch (_) {}
  return JSON.parse(JSON.stringify(DEFAULT_DB));
}

function saveLocalDB(db) {
  localStorage.setItem(STORAGE_KEYS.db, JSON.stringify(db));
  if (SYNC_CHANNEL) SYNC_CHANNEL.postMessage({ type: 'DB_UPDATED', ts: Date.now() });
}

function setSyncBadge(state, text) {
  const dot = document.getElementById('sync-dot');
  const label = document.getElementById('sync-status');
  const icon = document.getElementById('sync-icon');
  if (label) label.textContent = text;
  if (dot) {
    dot.className = 'inline-block w-2 h-2 rounded-full ' + (
      state === 'ok' ? 'bg-emerald-400' : state === 'syncing' ? 'bg-amber-400' : 'bg-red-400'
    );
  }
  if (icon) icon.classList.toggle('animate-spin', state === 'syncing');
}

async function pullCloudDB(currentDB, onNotify) {
  const binId = (currentDB.config.binId || STORE_CONFIG.cloud.binId).trim();
  const accessKey = (currentDB.config.accessKey || STORE_CONFIG.cloud.accessKey).trim();
  const masterKey = (currentDB.config.masterKey || STORE_CONFIG.cloud.masterKey).trim();
  if (!binId) return currentDB;

  setSyncBadge('syncing', 'جاري المزامنة...');
  try {
    const headers = { 'X-Bin-Meta': 'false' };
    if (accessKey) headers['X-Access-Key'] = accessKey;
    else if (masterKey) headers['X-Master-Key'] = masterKey;

    let res = await fetch(`https://api.jsonbin.io/v3/b/${binId}/latest`, { headers, cache: 'no-store' });
    if (!res.ok && masterKey && headers['X-Access-Key']) {
      res = await fetch(`https://api.jsonbin.io/v3/b/${binId}/latest`, {
        headers: { 'X-Master-Key': masterKey, 'X-Bin-Meta': 'false' },
        cache: 'no-store'
      });
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const record = data.record || data;
    if (record && typeof record === 'object') {
      const merged = mergeDB(record);
      saveLocalDB(merged);
      setSyncBadge('ok', 'متزامن سحابياً');
      return merged;
    }
  } catch (err) {
    setSyncBadge('err', 'تعذرت المزامنة');
    if (onNotify) onNotify('تعذر الاتصال بـ JSONBin (' + err.message + ')', 'error');
  }
  return currentDB;
}

async function pushCloudDB(currentDB, onNotify) {
  const binId = (currentDB.config.binId || STORE_CONFIG.cloud.binId).trim();
  const masterKey = (currentDB.config.masterKey || STORE_CONFIG.cloud.masterKey).trim();
  if (!binId || !masterKey) return;

  setSyncBadge('syncing', 'جاري الحفظ...');
  try {
    const res = await fetch(`https://api.jsonbin.io/v3/b/${binId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Master-Key': masterKey },
      body: JSON.stringify(currentDB)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    setSyncBadge('ok', 'تم الحفظ سحابياً');
  } catch (err) {
    setSyncBadge('err', 'فشل الحفظ');
    if (onNotify) onNotify('تعذر الحفظ في السحابة: ' + err.message, 'error');
  }
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (_) {}
}

function showToast(message, type = 'info') {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  const map = {
    success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200',
    error: 'bg-red-950/95 border-red-500/50 text-red-200',
    info: 'bg-slate-900/95 border-blue-500/50 text-blue-100'
  };
  el.className = `pointer-events-auto border rounded-2xl px-4 py-3 text-xs font-bold shadow-xl ${map[type] || map.info}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }, 3200);
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function formatDate(iso) {
  try { return new Date(iso).toLocaleString('ar-OM', { dateStyle: 'short', timeStyle: 'short' }); } catch (_) { return ''; }
}

function parseCoupons(couponsJ) {
  try {
    const obj = typeof couponsJ === 'string' ? JSON.parse(couponsJ || '{}') : (couponsJ || {});
    return obj && typeof obj === 'object' ? obj : {};
  } catch (_) { return {}; }
}

function registerSW() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function checkRemoteVersion() {
  if (!location.protocol.startsWith('http')) return;
  try {
    const res = await fetch('./config.js?_t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const txt = await res.text();
    const match = txt.match(/const APP_VERSION = '([^']+)'/);
    if (match && match[1] && match[1] !== APP_VERSION) {
      showToast('يتوفر تحديث جديد للتطبيق، جاري التحديث...', 'info');
      setTimeout(() => location.reload(), 1200);
    }
  } catch (_) {}
}
