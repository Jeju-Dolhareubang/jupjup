// Supabase는 카카오에 늘 이메일까지 요청합니다. 이메일 권한이 없는 앱에서는 오류가 나므로 그 항목만 빼고 넘깁니다.
// 로그인하기 전에 부르는 주소라 verify_jwt는 끄고 배포합니다. 카카오 로그인 주소로만 이동합니다.
Deno.serve(async req => {
  if (req.method !== 'GET') return new Response(null, { status: 405 });
  const to = new URL(Deno.env.get('SUPABASE_URL') + '/auth/v1/authorize');
  const from = new URL(req.url).searchParams;
  for (const k of ['redirect_to', 'code_challenge', 'code_challenge_method']) if (from.has(k)) to.searchParams.set(k, from.get(k)!);
  to.searchParams.set('provider', 'kakao');
  const r = await fetch(to, { redirect: 'manual', signal: AbortSignal.timeout(10000) }).catch(() => null);
  await r?.body?.cancel();
  let u: URL | null = null; try { u = new URL(r?.headers.get('location') ?? ''); } catch { /* 아래에서 처리 */ }
  if (u?.origin !== 'https://kauth.kakao.com') { console.error('kakao authorize', r?.status); return new Response('Kakao login is not available.', { status: 502 }); }
  u.searchParams.set('scope', (u.searchParams.get('scope') ?? '').split(/[ ,]+/).filter(s => s && s !== 'account_email').join(' '));
  return new Response(null, { status: 302, headers: { location: u.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
});
