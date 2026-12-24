// 초대받은 사람의 계정을 만듭니다. 초대 코드는 데이터베이스(invite.sql)가 확인합니다.
// 인증 메일 없이 바로 쓸 수 있도록 서버에서 계정을 만듭니다.
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST', 'content-type': 'application/json', 'cache-control': 'no-store' };
const end = (status: number, error?: string) => new Response(JSON.stringify(error ? { error } : { ok: true }), { status, headers: H });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method !== 'POST') return end(405, 'method');
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? '').trim(), password = String(b?.password ?? ''), invite = String(b?.code ?? '').trim();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) return end(400, 'email');
  if (password.length < 8 || new TextEncoder().encode(password).length > 72) return end(400, 'password');
  if (!invite) return end(400, 'code');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const r = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/admin/users', {
    method: 'POST', headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { invite } }),
  }).catch(() => null);
  if (r?.ok) { await r.body?.cancel(); return end(200); }
  const j = await r?.json().catch(() => null), why = j?.error_code || j?.code;
  if (why === 'email_exists' || why === 'user_already_exists') return end(409, 'exists');
  if (why === 'weak_password') return end(400, 'password');
  if (/invite required|database error/i.test(j?.msg ?? j?.message ?? '')) return end(403, 'code');
  console.error('join failed', r?.status, why);
  return end(502, 'fail');
});
