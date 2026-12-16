export type Word = { id: number; word: string; category: string; youtube: string; keywords: string };
// 依「詞彙 > 同義詞 > 分類」比對問題，最多回傳 limit 個
export function matchWords(question: string, words: Word[], limit = 4): Word[] {
  const q = question.replace(/\s+/g, '');
  return words
    .map(w => ({ w, score: q.includes(w.word) ? 3 : (w.keywords || '').split(',').some(k => k && q.includes(k)) ? 2 : q.includes(w.category) ? 1 : 0 }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.w.id - b.w.id)
    .slice(0, limit)
    .map(x => x.w);
}
