import http from 'node:http';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import worker from '../src/index.ts';

const root = new URL('../../', import.meta.url);
const db = new DatabaseSync(':memory:');
for (const f of ['schema.sql', 'seed.words.sql']) db.exec(readFileSync(new URL('database/' + f, root), 'utf8'));
const DB = { prepare(sql) { let a = []; const s = db.prepare(sql); const o = {
  bind: (...x) => (a = x, o), first: async () => s.get(...a) ?? null,
  all: async () => ({ results: s.all(...a) }), run: async () => s.run(...a) }; return o; } };
const calls = []; let ai = 'ok'; const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('http://localhost')) return realFetch(url, init);
  calls.push({ url: String(url), init });
  if (String(url).includes('line.me') || ai === 'fail') return new Response('{}', { status: ai === 'fail' && !String(url).includes('line.me') ? 500 : 200 });
  return Response.json({ content: [{ type: 'text', text: 'AI 的回答' }] });
};
const env = { DB, ANTHROPIC_API_KEY: 'k', LINE_MODE: 'mock', LINE_CHANNEL_SECRET: 's', LINE_CHANNEL_ACCESS_TOKEN: 't' };
const call = (path, body, e = env, headers = {}) => worker.fetch(new Request('http://x' + path, {
  method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), e, { waitUntil() {} });
const ask = async (q, e) => (await call('/api/ask', { question: q }, e)).json();

// 1. 資料庫與備用資料一致
const api = (await (await call('/api/words')).json()).words;
const local = vm.runInNewContext(readFileSync(new URL('frontend/js/data.js', root), 'utf8') + ';WORDS');
const key = l => JSON.stringify(l.map(w => [w.word, w.category, w.youtube]));
assert.equal(key(api), key(local));
assert.ok(api.every(w => /^[\w-]{11}$/.test(w.youtube)) && new Set(api.map(w => w.youtube)).size === 9);
// 2. AI 問答與真實 API 的請求格式
let r = await ask('怎麼跟老師說謝謝？');
assert.equal(r.mode, 'ai'); assert.equal(r.answer, 'AI 的回答');
assert.deepEqual(r.words.map(w => w.word).sort(), ['老師', '謝謝']);
assert.equal(r.words.find(w => w.word === '謝謝').youtube, 'Ypw9fBo3pQo');
const req = calls.at(-1), sent = JSON.parse(req.init.body);
assert.equal(req.url, 'https://api.anthropic.com/v1/messages');
assert.equal(req.init.headers['x-api-key'], 'k'); assert.equal(req.init.headers['anthropic-version'], '2023-06-01');
assert.equal(sent.model, 'claude-haiku-5-5'); assert.ok(sent.system.includes('謝謝（問候）') && sent.system.includes('不可描述手形'));
assert.equal(sent.messages[0].content, '怎麼跟老師說謝謝？');
// 3. 同義詞、分類、查無資料
assert.equal((await ask('爸爸怎麼比')).words[0].word, '爸媽');
assert.equal((await ask('問候的手語')).words.length, 4);
const n = calls.length; r = await ask('量子力學');
assert.equal(r.mode, 'not_found'); assert.equal(r.words.length, 0); assert.equal(calls.length, n, '查無詞彙不應呼叫 AI');
// 4. 輸入驗證、AI 失敗、每日上限
assert.equal((await call('/api/ask', { question: '' })).status, 400);
assert.equal((await call('/api/ask', { question: 'a'.repeat(501) })).status, 400);
ai = 'fail'; r = await ask('謝謝'); assert.equal(r.mode, 'retrieval'); assert.equal(r.words[0].word, '謝謝'); ai = 'ok';
const m = calls.length; r = await ask('謝謝', { ...env, AI_DAILY_LIMIT: '0' }); assert.equal(r.mode, 'retrieval'); assert.equal(calls.length, m);
// 5. 資料庫紀錄與外鍵
assert.ok(db.prepare('SELECT COUNT(*) n FROM answer_words').get().n >= 5);
assert.throws(() => db.prepare('INSERT INTO answer_words VALUES(999,999)').run());
// 6. LINE（模擬模式、簽章、回覆）
assert.equal((await (await call('/api/line/simulate', { question: '再見' })).json()).simulated, true);
assert.equal((await call('/api/line/simulate', { question: '再見' }, { ...env, LINE_MODE: 'live' })).status, 404);
const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', message: { type: 'text', text: '謝謝' } }] }); let p;
assert.equal((await call('/api/line/webhook', body, env, { 'x-line-signature': 'bad' })).status, 401);
await worker.fetch(new Request('http://x/api/line/webhook', { method: 'POST', body, headers: { 'x-line-signature': createHmac('sha256', 's').update(body).digest('base64') } }), env, { waitUntil: x => { p = x; } }); await p;
const rep = JSON.parse(calls.filter(c => c.url.includes('line.me')).at(-1).init.body);
assert.equal(rep.replyToken, 'rt'); assert.ok(rep.messages[0].text.includes('watch?v=Ypw9fBo3pQo'));
// 7. 前端：真實 HTTP 載入頁面、語法、網頁呼叫 API
new vm.Script(readFileSync(new URL('frontend/js/app.js', root), 'utf8'));
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = http.createServer(async (q, res) => {
  if (q.url.startsWith('/api/')) {
    let b = ''; for await (const c of q) b += c;
    const x = await worker.fetch(new Request('http://x' + q.url, { method: q.method, body: q.method === 'POST' ? b : undefined }), env, { waitUntil() {} });
    res.writeHead(x.status, { 'content-type': 'application/json' }); return res.end(await x.text());
  }
  const f = new URL('frontend' + (q.url === '/' ? '/index.html' : q.url), root);
  if (!existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[f.pathname.split('.').pop()] }); res.end(readFileSync(f));
});
await new Promise(x => server.listen(0, x)); const base = 'http://localhost:' + server.address().port;
const page = await (await fetch(base + '/')).text();
assert.ok(page.includes('id="askForm"') && page.includes('id="grid"'));
for (const ref of [...page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(x => x[1])) assert.equal((await fetch(base + '/' + ref)).status, 200);
const viaHttp = await (await fetch(base + '/api/ask', { method: 'POST', body: JSON.stringify({ question: '幫忙' }) })).json();
assert.equal(viaHttp.words[0].word, '幫忙');
server.close();
console.log('全部測試通過');
