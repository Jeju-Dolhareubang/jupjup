import { make } from './page.js';
// 로그인 확인은 page.js가 직접 하므로 verify_jwt는 끄고 배포합니다.
Deno.serve(make({ url: Deno.env.get('SUPABASE_URL')!, key: Deno.env.get('SUPABASE_ANON_KEY') ?? '' }));
