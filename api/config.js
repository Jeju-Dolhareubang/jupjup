// 브라우저에 공개해도 되는 연결 정보만 내려줍니다. 비밀 키가 잘못 들어 있으면 내보내지 않습니다.
export function readConfig(env = process.env) {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!url || !key) return { error: 'missing' };
  let role = ''; try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch {}
  if (key.startsWith('sb_secret_') || role === 'service_role') return { error: 'secret-key' };
  return { url, key };
}
export default function handler(req, res) {
  const c = readConfig();
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = c.error ? 503 : 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(c));
}
