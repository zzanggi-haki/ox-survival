// 폰과 강사 화면이 실시간 연결에 쓸 Supabase 주소와 공개 키를 알려 줍니다.
// (공개 키 = anon / publishable 키. 브라우저에 보여도 되는 키입니다)
import { send } from './_lib.js';

export default function handler(req, res) {
  const env = process.env;
  const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  send(res, 200, { supabaseUrl, supabaseKey });
}
