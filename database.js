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

    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`, args: [] });
    await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_label)`, args: [] });

    const { rows } = await db.execute({ sql: 'PRAGMA table_info(sessions)', args: [] });
    const hasRole = rows.some(c => String(c.name).toLowerCase() === 'role');
    if (!hasRole) {
        console.log('⚠️  Миграция sessions: пересоздаю таблицу (старые сессии недействительны)');
        await db.execute({ sql: 'DROP TABLE sessions', args: [] });
        await db.execute({ sql: `
            CREATE TABLE sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                expires INTEGER NOT NULL
            )
        `, args: [] });
        await db.execute({ sql: `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`, args: [] });
    }
}

const ready = initDb();

module.exports = { db, ready };