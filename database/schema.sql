CREATE TABLE categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE words(id INTEGER PRIMARY KEY, word TEXT NOT NULL UNIQUE, category_id INTEGER NOT NULL REFERENCES categories(id), youtube_id TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE questions(id INTEGER PRIMARY KEY, content TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'web' CHECK(source IN('web','line','simulator')), created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE answers(id INTEGER PRIMARY KEY, question_id INTEGER NOT NULL REFERENCES questions(id), content TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN('ai','retrieval','not_found')), created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE answer_words(answer_id INTEGER NOT NULL REFERENCES answers(id), word_id INTEGER NOT NULL REFERENCES words(id), PRIMARY KEY(answer_id, word_id));
