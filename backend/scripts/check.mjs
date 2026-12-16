// 部署前檢查：把 Cloudflare 看不懂的失敗，變成看得懂的說明
import { readFileSync, existsSync } from 'node:fs';
const toml = readFileSync('wrangler.toml', 'utf8');
const errs = [];
const id = toml.match(/database_id\s*=\s*"([^"]*)"/)?.[1];
if (!/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id ?? ''))
  errs.push('wrangler.toml 的 database_id 不是真正的 D1 ID。請到 Cloudflare → Storage & Databases → D1 → focusflow，複製 Database ID（格式像 xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx）貼上。');
const dir = toml.match(/\[assets\][^[]*?directory\s*=\s*"([^"]+)"/)?.[1];
if (dir && !existsSync(dir + '/index.html'))
  errs.push(`找不到前端網頁 ${dir}/index.html。請確認 frontend 資料夾已上傳到 GitHub，且 Root directory 設為 backend。`);
if (!existsSync('src/index.ts')) errs.push('找不到 src/index.ts。Root directory 必須是 backend。');
if (errs.length) { console.error('\n部署前檢查失敗：\n- ' + errs.join('\n- ') + '\n'); process.exit(1); }
console.log('部署前檢查通過');
