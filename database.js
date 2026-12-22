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
                answer_text TEXT,
                explanation TEXT,
                revision_criterion TEXT,
                revision_comment TEXT,
                first_submitted_at DATETIME,
                updated_at DATETIME,
                PRIMARY KEY (student_id, activity_id)
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS question_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                activity_id INTEGER NOT NULL,
                question_id INTEGER NOT NULL,
                chosen_option INTEGER,
                chosen_text TEXT,
                is_correct INTEGER NOT NULL DEFAULT 0,
                attempt_number INTEGER NOT NULL DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS scenarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                group_label TEXT NOT NULL,
                date TEXT NOT NULL,
                lecture_id INTEGER,
                test_id INTEGER,
                task_id INTEGER,
                deadline TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS journal_lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                group_label TEXT NOT NULL,
                lesson_date TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(group_label, lesson_date)
            )
        `,
        args: []
    });

    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS journal_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                points INTEGER NOT NULL,
                type TEXT DEFAULT 'activity',
                comment TEXT,
                lesson_date TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `,
        args: []
    });

    // 🔧 Заметки к лекциям (серверное хранение)
    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS lecture_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                lecture_id INTEGER NOT NULL,
                page INTEGER,
                kind TEXT DEFAULT 'note',
                text TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME
            )
        `,
        args: []
    });

    // 🔧 План подготовки к следующей паре (задаёт преподаватель)
    await db.execute({
        sql: `
            CREATE TABLE IF NOT EXISTS prep_plans (
                group_label TEXT PRIMARY KEY,
                title TEXT,
                date TEXT,
                steps_json TEXT,
                updated_at DATETIME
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

    if (!compCols.some(c => String(c.name).toLowerCase() === 'answer_text')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN answer_text TEXT', args: [] });
    }
    if (!compCols.some(c => String(c.name).toLowerCase() === 'explanation')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN explanation TEXT', args: [] });
    }
    if (!compCols.some(c => String(c.name).toLowerCase() === 'revision_criterion')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN revision_criterion TEXT', args: [] });
    }
    if (!compCols.some(c => String(c.name).toLowerCase() === 'revision_comment')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN revision_comment TEXT', args: [] });
    }
    if (!compCols.some(c => String(c.name).toLowerCase() === 'first_submitted_at')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN first_submitted_at DATETIME', args: [] });
    }
    if (!compCols.some(c => String(c.name).toLowerCase() === 'updated_at')) {
        await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN updated_at DATETIME', args: [] });
    }

    // Бэкфилл first_submitted_at для старых записей
    try {
        await db.execute({
            sql: `
                UPDATE completions
                SET first_submitted_at = COALESCE(first_submitted_at, completed_at, CURRENT_TIMESTAMP)
                WHERE first_submitted_at IS NULL
            `,
            args: []
        });
    } catch (e) {}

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

    const { rows: jeCols } = await db.execute({
        sql: 'PRAGMA table_info(journal_entries)',
        args: []
    });
    if (!jeCols.some(c => String(c.name).toLowerCase() === 'lesson_date')) {
        await db.execute({ sql: 'ALTER TABLE journal_entries ADD COLUMN lesson_date TEXT', args: [] });
    }

    // ===== ИНДЕКСЫ =====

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

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_qa_activity ON question_attempts(activity_id)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_qa_student_activity ON question_attempts(student_id, activity_id)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_scenarios_group ON scenarios(group_label, date)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_journal_entries_student ON journal_entries(student_id)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_journal_entries_lesson ON journal_entries(lesson_date)',
        args: []
    });

    await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_lecture_notes_user ON lecture_notes(user_id, role, lecture_id)',
        args: []
    });
}

const ready = initDb();

module.exports = { db, ready };