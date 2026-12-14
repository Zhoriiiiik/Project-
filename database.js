require('dotenv').config();
const { createClient } = require('@libsql/client');
const path = require('path');

const url = process.env.TURSO_DATABASE_URL || `file:${path.join(__dirname, 'database.sqlite')}`;
const authToken = process.env.TURSO_AUTH_TOKEN;

const db = createClient(authToken ? { url, authToken } : { url });

async function initDb() {
    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            course INTEGER NOT NULL,
            semester INTEGER NOT NULL,
            group_label TEXT NOT NULL,
            registration_date DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, args: [] });

    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            expires INTEGER NOT NULL
        )
    `, args: [] });

    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS lectures (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course INTEGER NOT NULL,
            semester INTEGER NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            is_visible INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, args: [] });

    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course INTEGER NOT NULL,
            semester INTEGER NOT NULL,
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            xp INTEGER DEFAULT 10,
            is_visible INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, args: [] });

    // НОВАЯ ТАБЛИЦА: Вопросы для тестов и квизов
    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS activity_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            activity_id INTEGER NOT NULL,
            question_text TEXT NOT NULL,
            options_json TEXT NOT NULL,
            correct_option INTEGER NOT NULL,
            FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE
        )
    `, args: [] });

    await db.execute({ sql: `
        CREATE TABLE IF NOT EXISTS completions (
            student_id INTEGER NOT NULL,
            activity_id INTEGER NOT NULL,
            completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (student_id, activity_id)
        )
    `, args: [] });

    // ===== МИГРАЦИИ =====

    const { rows: actCols } = await db.execute({ sql: 'PRAGMA table_info(activities)', args: [] });
    if (!actCols.some(c => String(c.name).toLowerCase() === 'xp')) {
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN xp INTEGER DEFAULT 10', args: [] });
    }
    if (!actCols.some(c => String(c.name).toLowerCase() === 'file_data')) {
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_data TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_name TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_type TEXT', args: [] });
    }

    const { rows: lecCols } = await db.execute({ sql: 'PRAGMA table_info(lectures)', args: [] });
    if (!lecCols.some(c => String(c.name).toLowerCase() === 'file_name')) {
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN file_name TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN file_type TEXT', args: [] });
    }

    if (!lecCols.some(c => String(c.name).toLowerCase() === 'is_visible')) {
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN is_visible INTEGER DEFAULT 1', args: [] });
    }
    if (!actCols.some(c => String(c.name).toLowerCase() === 'is_visible')) {
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN is_visible INTEGER DEFAULT 1', args: [] });
    }

    // Индексы
    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`, args: [] });
    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_label)`, args: [] });
    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_questions_activity ON activity_questions(activity_id)`, args: [] });

    // Проверка наличия role в sessions
    const { rows } = await db.execute({ sql: 'PRAGMA table_info(sessions)', args: [] });
    const hasRole = rows.some(c => String(c.name).toLowerCase() === 'role');
    if (!hasRole) {
        await db.execute({ sql: 'DROP TABLE sessions', args: [] });
        await db.execute({ sql: `CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL)`, args: [] });
    }
}

const ready = initDb();

module.exports = { db, ready };