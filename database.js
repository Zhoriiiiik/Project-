require('dotenv').config();
const { createClient } = require('@libsql/client');
const path = require('path');

const url = process.env.TURSO_DATABASE_URL || `file:${path.join(__dirname, 'database.sqlite')}`;
const authToken = process.env.TURSO_AUTH_TOKEN;

const db = createClient(authToken ? { url, authToken } : { url });

async function initDb() {
    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                course INTEGER NOT NULL,
                semester INTEGER NOT NULL,
                group_label TEXT NOT NULL,
                registration_date DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                expires INTEGER NOT NULL
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS lectures (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                course INTEGER NOT NULL,
                semester INTEGER NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                is_visible INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS activities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                course INTEGER NOT NULL,
                semester INTEGER NOT NULL,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                xp INTEGER DEFAULT 10,
                is_visible INTEGER DEFAULT 1,
                is_deleted INTEGER DEFAULT 0,
                time_limit INTEGER,
                correct_answer TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS activity_questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                activity_id INTEGER NOT NULL,
                question_text TEXT NOT NULL,
                options_json TEXT NOT NULL,
                correct_option INTEGER NOT NULL,
                question_type TEXT DEFAULT 'choice',
                correct_text TEXT
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS task_photos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                activity_id INTEGER NOT NULL,
                photo_data TEXT NOT NULL,
                photo_name TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS completions (
                student_id INTEGER NOT NULL,
                activity_id INTEGER NOT NULL,
                completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                earned_xp INTEGER DEFAULT 0,
                checked INTEGER DEFAULT 0,
                PRIMARY KEY (student_id, activity_id)
            )
        `,
        args: []
    });

    // ===== МИГРАЦИИ =====

    const { rows: actCols } = await db.execute({
        sql: 'PRAGMA table_info(activities)',
        args: []
    });

    const addAct = async (col, def) => {
        if (!actCols.some(c => String(c.name).toLowerCase() === col)) {
            await db.execute({
                sql: `ALTER TABLE activities ADD COLUMN ${col} ${def}`,
                args: []
            });
        }
    };

    await addAct('xp', 'INTEGER DEFAULT 10');
    await addAct('file_data', 'TEXT');
    await addAct('file_name', 'TEXT');
    await addAct('file_type', 'TEXT');
    await addAct('is_visible', 'INTEGER DEFAULT 1');
    await addAct('is_deleted', 'INTEGER DEFAULT 0');
    await addAct('time_limit', 'INTEGER');
    await addAct('correct_answer', 'TEXT');

    const { rows: lecCols } = await db.execute({
        sql: 'PRAGMA table_info(lectures)',
        args: []
    });

    if (!lecCols.some(c => String(c.name).toLowerCase() === 'file_name')) {
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN file_name TEXT', args: [] });
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN file_type TEXT', args: [] });
    }

    if (!lecCols.some(c => String(c.name).toLowerCase() === 'is_visible')) {
        await db.execute({ sql: 'ALTER TABLE lectures ADD COLUMN is_visible INTEGER DEFAULT 1', args: [] });
    }

    const { rows: compCols } = await db.execute({
        sql: 'PRAGMA table_info(completions)',
        args: []
    });

    if (!compCols.some(c => String(c.name).toLowerCase() === 'earned_xp')) {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN earned_xp INTEGER DEFAULT 0',
            args: []
        });
        await db.execute({
            sql: `
                UPDATE completions
                SET earned_xp = COALESCE(
                    (SELECT xp FROM activities WHERE id = completions.activity_id),
                    0
                )
                WHERE earned_xp = 0
            `,
            args: []
        });
    }

    if (!compCols.some(c => String(c.name).toLowerCase() === 'checked')) {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN checked INTEGER DEFAULT 0',
            args: []
        });
    }

    const { rows: qCols } = await db.execute({
        sql: 'PRAGMA table_info(activity_questions)',
        args: []
    });

    if (!qCols.some(c => String(c.name).toLowerCase() === 'question_type')) {
        await db.execute({
            sql: `ALTER TABLE activity_questions ADD COLUMN question_type TEXT DEFAULT 'choice'`,
            args: []
        });
    }

    if (!qCols.some(c => String(c.name).toLowerCase() === 'correct_text')) {
        await db.execute({
            sql: 'ALTER TABLE activity_questions ADD COLUMN correct_text TEXT',
            args: []
        });
    }

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_label)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_questions_activity ON activity_questions(activity_id)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_photos_student_activity ON task_photos(student_id, activity_id)',
        args: []
    });
}

const ready = initDb();

module.exports = { db, ready };