// PIN checked only on the server. The underlying Supabase password stays secret.
//
// 兩種帳戶（同一個 endpoint，靠 body.account 分）：
//   admin  → ADMIN_PIN           （原有行為，唔變）
//   viewer → VIEWER_PW（可選）    （成員只讀：睇晒但改唔到、冇統計）
//            唔設 VIEWER_PW 就直接用輸入嘅密碼做 viewer 帳戶嘅 Supabase 密碼
//
// 兩者都係「PIN → 伺服器用固定 Supabase 帳戶換 session」：
//   · 前端永遠見唔到 Supabase 密碼
//   · PIN 只存喺 Vercel 環境變數，改 PIN = 改 env + redeploy
//   · 真正權限仍然由 Supabase RLS 鎖死（viewer 寫唔到、睇唔到統計）
//
// 成員帳戶 fixed email（同 migrations/20261203-store-roles.sql 一致）。
// 想轉 email 就要同時改 SQL 嘅 is_store_viewer()。
const { timingSafeEqual } = require('node:crypto');
const attempts = new Map();
const VIEWER_EMAIL = 'viewer@skwscout.org.hk';

// 長度唔同都照做一次 timingSafeEqual，避免長度差異成為側信道
function samePin(input, expected) {
  const a = Buffer.from(String(input == null ? '' : input));
  const b = Buffer.from(String(expected == null ? '' : expected));
  if (a.length !== b.length) {
    const pad = Buffer.alloc(b.length);
    a.copy(pad, 0, 0, Math.min(a.length, b.length));
    timingSafeEqual(pad, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (code, data) => res.status(code).send(JSON.stringify(data));
  if (req.method !== 'POST') return send(405, { error: '只接受 POST' });
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(403, { error: '來源不符' });
  } catch { return send(403, { error: '來源不符' }); }

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return send(400, { error: '無效請求' }); }
  const account = body && body.account === 'viewer' ? 'viewer' : 'admin';

  const {
    ADMIN_PIN, ADMIN_EMAIL, ADMIN_AUTH_PASSWORD,
    VIEWER_PW, VIEWER_AUTH_PASSWORD,
    SUPABASE_URL, SUPABASE_ANON_KEY
  } = process.env;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return send(503, { error: '登入尚未設定，請按部署說明設定環境變數。' });
  }

  // 管理員一定要有完整設定；成員可以完全唔設 env（見下面）。
  if (account === 'admin' && (!ADMIN_PIN || !ADMIN_EMAIL || !ADMIN_AUTH_PASSWORD)) {
    return send(503, { error: '管理員登入尚未設定，請按部署說明設定環境變數。' });
  }

  const submitted = String((body && body.password) || '');
  const email = account === 'viewer' ? VIEWER_EMAIL : ADMIN_EMAIL;

  // 成員密碼有兩種玩法：
  //   A. 唔設 VIEWER_PW → 輸入嘅密碼就係 viewer 帳戶嘅 Supabase 密碼
  //      （最簡單：Supabase Add user 時直接將「成員密碼」設做密碼，Vercel 一個 env 都唔使加）
  //   B. 設 VIEWER_PW → 先驗成員 PIN，再用 VIEWER_AUTH_PASSWORD（冇就同 PIN 一樣）換 session
  let authPassword;
  if (account === 'viewer') {
    if (!submitted) return send(401, { error: '密碼不正確' });
    if (VIEWER_PW && !samePin(submitted, VIEWER_PW)) return send(401, { error: '密碼不正確' });
    authPassword = VIEWER_AUTH_PASSWORD || VIEWER_PW || submitted;
  } else {
    authPassword = ADMIN_AUTH_PASSWORD;
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0];
  const key = account + ':' + ip;
  const now = Date.now();
  for (const [k, entry] of attempts) if (entry.until < now) attempts.delete(k);
  const entry = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
  if (entry.count >= 5) return send(429, { error: '嘗試次數過多，請 15 分鐘後再試。' });
  entry.count++; attempts.set(key, entry);

  if (account === 'admin' && !samePin(submitted, ADMIN_PIN)) return send(401, { error: '密碼不正確' });

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: authPassword }),
      signal: AbortSignal.timeout(8000)
    });
    const session = await response.json();
    if (!response.ok) {
      if (account === 'viewer') {
        return send(VIEWER_PW ? 503 : 401, {
          error: VIEWER_PW
            ? '成員帳戶設定有誤：請確認 Supabase 有 viewer@skwscout.org.hk 呢個用戶，密碼同 VIEWER_AUTH_PASSWORD 一致。'
            : '成員密碼不正確，或 viewer 帳戶未設定。'
        });
      }
      return send(503, { error: '管理員帳戶設定有誤，請檢查伺服器設定。' });
    }
    attempts.delete(key);
    return send(200, { access_token: session.access_token, refresh_token: session.refresh_token });
  } catch {
    return send(503, { error: '登入服務暫時無法連線，請稍後再試。' });
  }
};
