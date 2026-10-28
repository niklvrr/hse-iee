PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);
INSERT OR IGNORE INTO schema_version VALUES (1);
CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (
 id TEXT PRIMARY KEY, exercise_id TEXT NOT NULL, skill TEXT NOT NULL,
 status TEXT NOT NULL, revision INTEGER NOT NULL, started_at TEXT NOT NULL,
 deadline TEXT, submitted_at TEXT, snapshot TEXT NOT NULL, answers TEXT NOT NULL,
 transcript TEXT NOT NULL DEFAULT '', transcript_source TEXT NOT NULL DEFAULT 'none',
 audio_file TEXT, audio_mime TEXT, result TEXT
);
CREATE INDEX IF NOT EXISTS attempts_skill ON attempts(skill, status);
CREATE TABLE IF NOT EXISTS answer_history (
 attempt_id TEXT NOT NULL REFERENCES attempts(id), revision INTEGER NOT NULL,
 saved_at TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY(attempt_id, revision)
);
CREATE TABLE IF NOT EXISTS agent_jobs (
 id TEXT PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES attempts(id),
 context_hash TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS jobs_status ON agent_jobs(status);
CREATE TABLE IF NOT EXISTS assessments (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES agent_jobs(id),
 submission_id TEXT NOT NULL REFERENCES attempts(id), version INTEGER NOT NULL,
 imported_at TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, json TEXT NOT NULL,
 UNIQUE(submission_id, version)
);
CREATE TABLE IF NOT EXISTS import_log (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, status TEXT NOT NULL, message TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS task_state (id TEXT PRIMARY KEY, day INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS review_items (
 id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts(id),
 question_id TEXT NOT NULL, category TEXT NOT NULL, streak INTEGER NOT NULL DEFAULT 0,
 due TEXT NOT NULL, history TEXT NOT NULL DEFAULT '[]', mastered INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS material_state (id TEXT PRIMARY KEY, favorite INTEGER NOT NULL DEFAULT 0, studied INTEGER NOT NULL DEFAULT 0, tags TEXT NOT NULL DEFAULT '');
