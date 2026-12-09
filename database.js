require('dotenv').config();
const { createClient } = require('@libsql/client');
const path = require('path');

const url = process.env.TURSO_DATABASE_URL || `file:${path.join(__dirname, 'database.sqlite')}`;
const authToken = process.env.TURSO_AUTH_TOKEN;

const db = createClient(authToken ? { url, authToken } : { url });

async function initDb() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            course INTEGER NOT NULL,
            semester INTEGER NOT NULL,
            group_label TEXT NOT NULL,
            registration_date DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            role TEXT NOT NULL,
            expires INTEGER NOT NULL
        )
    `);

    await db.execute(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`);
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_label)`);

    // Миграция: старая таблица sessions без колонки role
    const { rows } = await db.execute('PRAGMA table_info(sessions)');
    const hasRole = rows.some(c => String(c.name).toLowerCase() === 'role');
    if (!hasRole) {
        console.log('⚠️  Миграция sessions: пересоздаю таблицу (старые сессии недействительны)');
        await db.execute('DROP TABLE sessions');
        await db.execute(`
            CREATE TABLE sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                expires INTEGER NOT NULL
            )
        `);
        await db.execute(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)`);
    }
}

const ready = initDb();

module.exports = { db, ready };