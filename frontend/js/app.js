// 純函式：依分類與關鍵字篩選詞彙（可在 Node 中測試）
function filterWords(words, query, category) {
  const q = (query || "").trim().replace(/\s+/g, "").toLowerCase();
  return words.filter((w) => {
    if (category && category !== "全部" && w.category !== category) return false;
    if (!q) return true;
    return w.word.includes(q) || w.category.includes(q);
  });
}
if (typeof module !== "undefined") module.exports = { filterWords };

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const state = { query: "", category: "全部" };
  let words = WORDS, source = "本機備用資料（js/data.js）";
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

  function cardHTML(w) {
    const media = w.youtube
      ? `<button type="button" class="play" data-id="${esc(w.youtube)}" aria-label="播放「${esc(w.word)}」手語示範影片"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg><span>播放示範影片</span></button>`
      : `<div class="media--empty"><span>示範影片尚未新增</span></div>`;
    const link = w.youtube ? `<a class="yt" href="https://www.youtube.com/watch?v=${esc(w.youtube)}" target="_blank" rel="noopener">在 YouTube 開啟<span class="sr-only">「${esc(w.word)}」影片（另開新分頁）</span></a>` : "";
    return `<article class="card"><div class="media">${media}</div>
      <div class="card__body"><span class="tag">${esc(w.category)}</span><h3>${esc(w.word)}</h3>${link}</div></article>`;
  }

  function render() {
    const list = filterWords(words, state.query, state.category);
    $("grid").innerHTML = list.map(cardHTML).join("");
    $("empty").hidden = list.length > 0;
    const scope = state.category === "全部" ? "" : `「${state.category}」分類中`;
    $("status").textContent = `${scope}共找到 ${list.length} 個詞彙・資料來源：${source}`;
    document.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.cat === state.category)));
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest(".play"); if (!b) return;
    const box = b.parentElement;
    box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.id}?autoplay=1&rel=0&playsinline=1" title="手語示範影片" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  });

  function buildChips() {
    const cats = ["全部", ...new Set(words.map((w) => w.category))];
    $("chips").innerHTML = cats.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  }
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    state.category = b.dataset.cat; render();
  });
  $("q").addEventListener("input", (e) => { state.query = e.target.value; render(); });
  $("searchForm").addEventListener("submit", (e) => { e.preventDefault(); state.query = $("q").value; render(); });
  $("resetBtn").addEventListener("click", () => { state.query = ""; state.category = "全部"; $("q").value = ""; render(); $("q").focus(); });
  $("startBtn").addEventListener("click", () => setTimeout(() => $("q").focus({ preventScroll: true }), 400));

  // 手機選單
  $("menuBtn").addEventListener("click", () => {
    const open = $("menu").classList.toggle("open");
    $("menuBtn").setAttribute("aria-expanded", String(open));
  });
  $("menu").addEventListener("click", (e) => { if (e.target.tagName === "A") { $("menu").classList.remove("open"); $("menuBtn").setAttribute("aria-expanded", "false"); } });

  // 深色／淺色模式：預設跟隨系統，手動選擇會記住
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    $("themeBtn").textContent = t === "dark" ? "淺色模式" : "深色模式";
    $("themeBtn").setAttribute("aria-pressed", String(t === "dark"));
  }
  let saved = null; try { saved = localStorage.getItem("ff-theme"); } catch (e) {}
  setTheme(saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  $("themeBtn").addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(t); try { localStorage.setItem("ff-theme", t); } catch (e) {}
  });

  $("askForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $("askInput").value.trim(); if (!q) return;
    const out = $("askAnswer"); out.hidden = false; out.textContent = "思考中…"; $("askCards").innerHTML = ""; $("askBtn").disabled = true;
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: q }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || "發生錯誤");
      out.textContent = d.answer;
      $("askCards").innerHTML = d.words.map(cardHTML).join("");
    } catch (err) {
      out.textContent = err instanceof TypeError || err instanceof SyntaxError ? "無法連線到後端。請用 npm run dev 啟動後，從 http://localhost:8787 開啟網站。" : "無法提問：" + err.message;
    } finally { $("askBtn").disabled = false; }
  });

  buildChips(); render();
  fetch("/api/words").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    if (!Array.isArray(d.words) || !d.words.length) return;
    words = d.words; source = "資料庫（後端 API）"; state.category = "全部"; buildChips(); render();
  }).catch(() => {});
}
