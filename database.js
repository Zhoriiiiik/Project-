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
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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

    // Миграции
    const { rows: actCols } = await db.execute({ sql: 'PRAGMA table_info(activities)', args: [] });
    if (!actCols.some(c => String(c.name).toLowerCase() === 'xp')) {
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN xp INTEGER DEFAULT 10', args: [] });
    }
    if (!actCols.some(c => String(c.name).toLowerCase() === 'file_data')) {
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_data TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_name TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE activities ADD COLUMN file_type TEXT', args: [] });
    }

    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`, args: [] });
    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_label)`, args: [] });

    const { rows } = await db.execute({ sql: 'PRAGMA table_info(sessions)', args: [] });
    const hasRole = rows.some(c => String(c.name).toLowerCase() === 'role');
    if (!hasRole) {
        await db.execute({ sql: 'DROP TABLE sessions', args: [] });
        await db.execute({ sql: `CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL)`, args: [] });
    }
}

const ready = initDb();

module.exports = { db, ready };