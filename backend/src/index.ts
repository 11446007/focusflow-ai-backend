import { matchWords, type Word } from './search.ts';

export interface Env {
  DB: any; LINE_MODE?: string; LINE_CHANNEL_SECRET?: string; LINE_CHANNEL_ACCESS_TOKEN?: string;
  ANTHROPIC_API_KEY?: string; ANTHROPIC_MODEL?: string;
  AI_API_URL?: string; AI_API_KEY?: string; AI_MODEL?: string; AI_DAILY_LIMIT?: string;
}
const json = (data: unknown, status = 200) => Response.json(data, { status });
const WORD_SQL = 'SELECT w.id, w.word, c.name AS category, w.youtube_id AS youtube, w.keywords FROM words w JOIN categories c ON c.id = w.category_id ORDER BY w.sort, w.id';
const SYSTEM = '你是台灣手語學習網站的小助手，使用繁體中文，回答在 80 字內。只能根據下方「相關詞彙」回答：說明詞彙所屬分類，並請使用者觀看網站提供的示範影片學習。不可描述手形、位置或動作，也不可編造手語打法或網站沒有的資訊。問題與手語詞彙無關時，簡短說明你只能協助手語詞彙。';

async function generate(env: Env, question: string, hits: Word[]) {
  const fallback = { text: `找到相關詞彙：${hits.map(h => `「${h.word}」`).join('')}，請觀看下方示範影片學習。（目前未使用 AI）`, mode: 'retrieval' };
  const used = await env.DB.prepare("SELECT COUNT(*) n FROM answers WHERE mode='ai' AND date(created_at)=date('now')").first();
  if (used.n >= Number(env.AI_DAILY_LIMIT ?? 200)) return fallback; // 每日上限，避免費用失控
  const system = SYSTEM + '\n相關詞彙：' + hits.map(h => `${h.word}（${h.category}）`).join('、');
  try {
    let text: string | undefined, ok = false;
    if (env.ANTHROPIC_API_KEY) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: env.ANTHROPIC_MODEL ?? 'claude-haiku-5-5', max_tokens: 400, system, messages: [{ role: 'user', content: question }] }),
        signal: AbortSignal.timeout(20000),
      });
      ok = res.ok; const d: any = await res.json();
      text = d.content?.find((c: any) => c.type === 'text')?.text;
    } else if (env.AI_API_URL && env.AI_API_KEY) { // 其他 OpenAI 相容的 AI 服務
      const res = await fetch(env.AI_API_URL, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.AI_API_KEY}` },
        body: JSON.stringify({ model: env.AI_MODEL, messages: [{ role: 'system', content: system }, { role: 'user', content: question }] }),
        signal: AbortSignal.timeout(20000),
      });
      ok = res.ok; const d: any = await res.json(); text = d.choices?.[0]?.message?.content;
    }
    if (ok && text) return { text, mode: 'ai' };
    console.error('AI 沒有回傳可用內容');
  } catch (e) { console.error('AI error', e); }
  return fallback;
}

export async function ask(env: Env, question: string, source: 'web' | 'line' | 'simulator') {
  const { results } = await env.DB.prepare(WORD_SQL).all();
  const hits = matchWords(question, results as Word[]);
  const answer = hits.length ? await generate(env, question, hits)
    : { text: `資料庫中找不到相關詞彙。目前可查詢：${(results as Word[]).map(w => w.word).join('、')}。`, mode: 'not_found' };
  const q = await env.DB.prepare('INSERT INTO questions(content,source) VALUES(?,?) RETURNING id').bind(question, source).first();
  const a = await env.DB.prepare('INSERT INTO answers(question_id,content,mode) VALUES(?,?,?) RETURNING id').bind(q.id, answer.text, answer.mode).first();
  for (const h of hits) await env.DB.prepare('INSERT INTO answer_words(answer_id,word_id) VALUES(?,?)').bind(a.id, h.id).run();
  return { answer: answer.text, mode: answer.mode, words: hits.map(({ id, word, category, youtube }) => ({ id, word, category, youtube })) };
}

export async function validSignature(secret: string, body: string, signature: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  try { return await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(signature), c => c.charCodeAt(0)), enc.encode(body)); }
  catch { return false; }
}

async function handleLine(env: Env, events: any[]) {
  for (const ev of events) try {
    if (ev.type !== 'message' || ev.message?.type !== 'text') continue;
    const r = await ask(env, ev.message.text.slice(0, 500), 'line');
    const text = [r.answer, ...r.words.map(w => `▶ ${w.word}\nhttps://www.youtube.com/watch?v=${w.youtube}`)].join('\n\n');
    const res = await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` },
      body: JSON.stringify({ replyToken: ev.replyToken, messages: [{ type: 'text', text: text.slice(0, 5000) }] }),
    });
    if (!res.ok) console.error('LINE reply failed', res.status);
  } catch (e) { console.error('LINE event failed', e); }
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/api/words') {
      const { results } = await env.DB.prepare(WORD_SQL).all();
      return json({ words: (results as Word[]).map(({ id, word, category, youtube }) => ({ id, word, category, youtube })) });
    }
    if (request.method !== 'POST') return json({ error: 'not found' }, 404);
    const raw = await request.text();
    let body: any;
    try { body = JSON.parse(raw) ?? {}; } catch { return json({ error: 'JSON 格式錯誤' }, 400); }
    if (pathname === '/api/line/webhook') {
      if (!env.LINE_CHANNEL_SECRET || !await validSignature(env.LINE_CHANNEL_SECRET, raw, request.headers.get('x-line-signature') ?? ''))
        return json({ error: '簽章驗證失敗' }, 401);
      ctx.waitUntil(handleLine(env, body.events ?? []));
      return json({ ok: true });
    }
    const simulate = pathname === '/api/line/simulate' && env.LINE_MODE === 'mock';
    if (pathname === '/api/ask' || simulate) {
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 500) return json({ error: '請輸入 1–500 字的問題' }, 400);
      return json({ ...await ask(env, question, simulate ? 'simulator' : 'web'), simulated: simulate });
    }
    return json({ error: 'not found' }, 404);
  },
};
