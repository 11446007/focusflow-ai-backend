# FocusFlow 資料庫 ERD

```mermaid
erDiagram
  categories ||--o{ words : "一個分類有多個詞彙"
  questions ||--o{ answers : "一個提問有一個回答"
  answers ||--o{ answer_words : "回答推薦多個詞彙"
  words ||--o{ answer_words : "詞彙可被多次推薦"
  categories {
    INTEGER id PK
    TEXT name UK
  }
  words {
    INTEGER id PK
    TEXT word UK
    INTEGER category_id FK
    TEXT youtube_id
    TEXT keywords
    INTEGER sort
  }
  questions {
    INTEGER id PK
    TEXT content
    TEXT source
    TEXT created_at
  }
  answers {
    INTEGER id PK
    INTEGER question_id FK
    TEXT content
    TEXT mode
    TEXT created_at
  }
  answer_words {
    INTEGER answer_id PK, FK
    INTEGER word_id PK, FK
  }
```

- `answer_words` 是 answers 與 words 的多對多關聯表，主鍵由兩個外鍵組成。
- `answers.mode`：`ai`（AI 回答）、`retrieval`（未使用 AI，資料庫比對）、`not_found`（找不到詞彙）。
- 已移除只存在於早期規劃、從未使用的資料表（users、courses、videos、transcripts、faq、scripts、short_videos、reviews、line_bindings）。
