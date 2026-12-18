// ============ НАСТРОЙКА PDF.JS ============
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',
    studentFilterGroup: 'all',
    teacherGroupFilter: '3-1',
    loginRole: 'student',
    isAuthenticated: false,
    role: null,
    currentUser: null,
    userId: null,
    userMeta: null,
    experience: 0,
    activityId: null,
    activityFilter: 'all',
    journalLessons: [],
    journalGroup: '3-1'
};

let _allActivities = [];
let _allLectures = [];
let _journalStudents = [];

let _tempQuestions = [];
let _editTempQuestions = [];

let _selectedFileData = null;
let _selectedFileName = null;
let _selectedFileType = null;

let _editActFileData = null;
let _editActFileName = null;
let _editActFileType = null;

let quizTimerInterval = null;
let quizTimeLeft = 0;

let _calViewYear = new Date().getFullYear();
let _calViewMonth = new Date().getMonth();
let _calSelectedDates = new Set();

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
        const normalized = dateStr.length === 10
            ? dateStr + 'T00:00:00Z'
            : dateStr.replace(' ', 'T') + 'Z';
        const d = new Date(normalized);
        return d.toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    } catch (e) { return dateStr; }
}

function formatLessonDate(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = String(dateStr).split('-');
    if (!y || !m || !d) return dateStr;
    return `${d}.${m}.${y}`;
}

function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function todayISO() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function api(path, opts = {}) {
    const res = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...opts
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, data: data || {}, status: res.status };
}

function getFileIcon(fileName) {
    if (!fileName) return null;
    const ext = fileName.split('.').pop().toLowerCase();
    if (['pdf'].includes(ext)) return { icon: 'fa-file-pdf', color: 'text-blush-500', bg: 'bg-blush-50' };
    if (['doc', 'docx'].includes(ext)) return { icon: 'fa-file-word', color: 'text-lav-500', bg: 'bg-lav-50' };
    if (['xls', 'xlsx'].includes(ext)) return { icon: 'fa-file-excel', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['zip', 'rar', '7z', 'tar'].includes(ext)) return { icon: 'fa-file-archive', color: 'text-sand-500', bg: 'bg-sand-100' };
    if (['py', 'js', 'ts'].includes(ext)) return { icon: 'fa-file-code', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['html', 'css', 'json'].includes(ext)) return { icon: 'fa-file-code', color: 'text-peach-600', bg: 'bg-peach-50' };
    return { icon: 'fa-file', color: 'text-mute', bg: 'bg-sand-100' };
}

const TYPE_CONFIG = {
    custom: { label: 'Задача', icon: 'fa-pen-fancy', bg: 'bg-lav-50', border: 'border-lav-200', text: 'text-lav-700', iconBg: 'bg-lav-100', badge: 'badge-lav' },
    cipher: { label: 'Шифры', icon: 'fa-key', bg: 'bg-peach-50', border: 'border-peach-200', text: 'text-peach-700', iconBg: 'bg-peach-100', badge: 'badge-rose' },
    quiz:   { label: 'Квиз',   icon: 'fa-question', bg: 'bg-blush-50', border: 'border-blush-200', text: 'text-blush-700', iconBg: 'bg-blush-100', badge: 'badge-rose' },
    game:   { label: 'Своя игра', icon: 'fa-dice', bg: 'bg-sand-200', border: 'border-sand-300', text: 'text-ink', iconBg: 'bg-sand-300', badge: 'badge-neutral' },
    test:   { label: 'Тест',   icon: 'fa-square-check', bg: 'bg-peach-100', border: 'border-peach-300', text: 'text-peach-700', iconBg: 'bg-peach-200', badge: 'badge-mint' }
};

const MONTH_NAMES_RU = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
];

function skeletonCards(count = 4, aspect = 'aspect-square') {
    return Array.from({ length: count }).map(() => `
        <div class="skeleton ${aspect} w-full" style="border-radius: var(--radius-lg);"></div>
    `).join('');
}

function emptyState(icon, title, text, ctaHtml = '') {
    return `
        <div class="empty-state">
            <div class="empty-state-icon"><i class="fas ${icon}"></i></div>
            <div class="empty-state-title">${title}</div>
            <div class="empty-state-text">${text}</div>
            ${ctaHtml ? `<div class="mt-4">${ctaHtml}</div>` : ''}
        </div>
    `;
}

// ============ МОДАЛКА ПРОСМОТРА ФОТО ============
function openPhotoModal(src) {
    document.getElementById('photoModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'photoModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="relative max-w-5xl max-h-[92vh]">
                <img src="${src}" class="max-w-full max-h-[92vh] rounded-2xl shadow-2xl bg-white" />
                <button onclick="document.getElementById('photoModal').remove()"
                        class="btn-icon absolute -top-3 -right-3 shadow-lg"
                        style="background:#fff; border-radius:9999px;" title="Закрыть">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// ============ ШАПКА ============
function renderHeader() {
    if (!state.isAuthenticated) return '';

    const isTeacher = state.role === 'teacher';
    const homePage = isTeacher ? 'teacher-materials' : 'materials';

    const navTeacher = [
        { page: 'teacher-students', icon: 'fa-clipboard-list', label: 'Журнал' },
        { page: 'teacher-materials', icon: 'fa-book', label: 'Материалы' },
        { page: 'teacher-submissions', icon: 'fa-camera', label: 'Проверка' },
        { page: 'teacher', icon: 'fa-user-circle', label: 'Кабинет' }
    ];
    const navStudent = [
        { page: 'materials', icon: 'fa-book-open', label: 'Материалы', match: ['materials', 'activity'] },
        { page: 'leaderboard', icon: 'fa-trophy', label: 'Рейтинг' },
        { page: 'profile', icon: 'fa-user', label: 'Профиль' }
    ];

    const nav = isTeacher ? navTeacher : navStudent;
    const navHtml = nav.map(item => {
        const active = state.currentPage === item.page || (item.match && item.match.includes(state.currentPage));
        return `
            <button onclick="navigate('${item.page}')"
                    class="segmented-item ${active ? 'active' : ''}">
                <i class="fas ${item.icon}"></i>
                <span class="hidden sm:inline">${item.label}</span>
            </button>
        `;
    }).join('');

    return `
        <header class="sticky top-0 z-50 glass">
            <div style="max-width: var(--maxw); margin: 0 auto; padding: 12px var(--gutter);">
                <div class="flex items-center justify-between gap-4">
                    <button onclick="navigate('${homePage}')"
                            class="flex items-center gap-3 group"
                            style="background:transparent; border:none; cursor:pointer;">
                        <div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                             style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                            <i class="fas fa-shield-halved text-white"></i>
                        </div>
                        <div class="text-left hidden sm:block">
                            <div class="font-extrabold leading-tight" style="font-size: 1.1rem; color: var(--ink);">
                                Crypto<span style="color: var(--rose-500);">Lab</span>
                            </div>
                            <div class="text-[10px] uppercase tracking-wider font-semibold" style="color: var(--mute);">
                                ${isTeacher ? 'Преподаватель' : 'Студент'}
                            </div>
                        </div>
                    </button>
                    <div class="flex items-center gap-2 sm:gap-3">
                        <div class="segmented">${navHtml}</div>
                        <button onclick="logout()" class="btn-icon" title="Выйти">
                            <i class="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    `;
}

// ============ ЛОГИН ============
function renderLoginPage() {
    const isStudent = state.loginRole === 'student';
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative"
             style="background:
                 radial-gradient(700px 400px at 15% 15%, rgba(252, 231, 243, 0.7), transparent 60%),
                 radial-gradient(700px 400px at 85% 85%, rgba(243, 232, 255, 0.55), transparent 60%),
                 var(--cream-50);">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="panel p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 mx-auto"
                             style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 12px 28px -8px rgba(219,39,119,.5);">
                            <i class="fas fa-shield-halved text-white text-2xl"></i>
                        </div>
                        <h1 style="margin-bottom: 4px;">Вход в систему</h1>
                        <p class="text-mute text-sm">CryptoLab — учебная платформа</p>
                    </div>

                    <div class="segmented w-full mb-6" style="display:flex;">
                        <button type="button" onclick="switchLoginRole('student')"
                                class="segmented-item flex-1 justify-center ${isStudent ? 'active' : ''}">
                            <i class="fas fa-user-graduate"></i> Студент
                        </button>
                        <button type="button" onclick="switchLoginRole('teacher')"
                                class="segmented-item flex-1 justify-center ${!isStudent ? 'active' : ''}">
                            <i class="fas fa-chalkboard-teacher"></i> Преподаватель
                        </button>
                    </div>

                    <form id="loginForm" class="space-y-4">
                        <div id="loginError" class="hidden p-3 rounded-xl text-sm"
                             style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>

                        <div class="form-group mb-0">
                            <label class="form-label">Логин (Фамилия и имя)</label>
                            <input type="text" id="loginUsername" class="form-input"
                                   placeholder="Иванов Иван" autocomplete="username" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Пароль</label>
                            <input type="password" id="loginPassword" class="form-input"
                                   placeholder="••••••••" autocomplete="current-password" required />
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg btn-block">
                            <i class="fas fa-sign-in-alt"></i> Войти
                        </button>

                        ${isStudent ? `
                        <div class="text-center pt-4" style="border-top:1px solid var(--line);">
                            <p class="text-mute text-sm">
                                Нет аккаунта?
                                <a href="#" onclick="event.preventDefault(); navigate('register')"
                                   class="font-semibold" style="color:var(--rose-500); text-decoration:none;">
                                    Создать аккаунт
                                </a>
                            </p>
                        </div>` : ''}
                    </form>
                </div>
            </div>
        </div>
    `;
}

function switchLoginRole(role) {
    state.loginRole = role;
    render();
}

// ============ РЕГИСТРАЦИЯ ============
function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative"
             style="background:
                 radial-gradient(700px 400px at 15% 15%, rgba(243, 232, 255, 0.7), transparent 60%),
                 radial-gradient(700px 400px at 85% 85%, rgba(252, 231, 243, 0.55), transparent 60%),
                 var(--cream-50);">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="panel p-8">
                    <div class="text-center mb-6">
                        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 mx-auto"
                             style="background: linear-gradient(135deg, var(--lav-400), var(--lav-600)); box-shadow: 0 12px 28px -8px rgba(168,85,247,.5);">
                            <i class="fas fa-user-plus text-white text-2xl"></i>
                        </div>
                        <h1 style="margin-bottom: 4px;">Регистрация</h1>
                        <p class="text-mute text-sm">Создайте аккаунт студента</p>
                    </div>

                    <div class="p-4 rounded-xl text-sm mb-6"
                         style="background: var(--rose-50); border: 1px solid var(--rose-200); color: var(--rose-700);">
                        <div class="font-bold flex items-center gap-2 mb-1">
                            <i class="fas fa-triangle-exclamation"></i> Важно запомнить
                        </div>
                        <div style="font-weight: 500; font-size: 13px; line-height: 1.5;">
                            Логин и пароль восстановить <b>невозможно</b> —
                            <b>запишите или сохраните</b> их в надёжном месте.
                        </div>
                    </div>

                    <form id="registerForm" class="space-y-4">
                        <div id="registerError" class="hidden p-3 rounded-xl text-sm"
                             style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>

                        <div class="form-group mb-0">
                            <label class="form-label">Фамилия и имя (это будет ваш логин)</label>
                            <input type="text" id="registerUsername" class="form-input"
                                   placeholder="Иванов Иван" autocomplete="username" required />
                            <div class="text-xs text-mute mt-1">
                                Сначала фамилия, затем имя. По этой записи вас будет видно в списке группы.
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Курс</label>
                                <select id="registerCourse" class="form-select" required
                                        onchange="updateRegisterSemesterOptions()">
                                    <option value="">Выбери</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Семестр</label>
                                <select id="registerSemester" class="form-select" required>
                                    <option value="">Сначала курс</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Пароль</label>
                            <input type="password" id="registerPassword" class="form-input"
                                   placeholder="минимум 6 символов" autocomplete="new-password" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Подтверждение пароля</label>
                            <input type="password" id="registerConfirmPassword" class="form-input"
                                   placeholder="повтори пароль" autocomplete="new-password" required />
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg btn-block">
                            <i class="fas fa-user-plus"></i> Создать аккаунт
                        </button>

                        <div class="text-center pt-4" style="border-top:1px solid var(--line);">
                            <p class="text-mute text-sm">
                                Есть аккаунт?
                                <a href="#" onclick="event.preventDefault(); navigate('login')"
                                   class="font-semibold" style="color:var(--rose-500); text-decoration:none;">
                                    Войти
                                </a>
                            </p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

function updateRegisterSemesterOptions() {
    const course = document.getElementById('registerCourse')?.value;
    const sem = document.getElementById('registerSemester');
    if (!sem) return;

    if (course === '3') {
        sem.innerHTML = '<option value="1">1 семестр</option><option value="2">2 семестр</option>';
    } else if (course === '4') {
        sem.innerHTML = '<option value="1">1 семестр</option>';
    } else {
        sem.innerHTML = '<option value="">Сначала курс</option>';
    }
}

// ============ ПРОФИЛЬ СТУДЕНТА ============
function renderProfilePage() {
    const meta = state.userMeta || {};
    const progress = Math.min(100, (state.experience / 500) * 100);

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-user"></i></div>
                <div class="page-header-text">
                    <h1>Профиль</h1>
                    <p>Личные данные и безопасность аккаунта</p>
                </div>
            </div>

            <div class="grid md:grid-cols-5 gap-6">
                <div class="md:col-span-3">
                    <div class="panel">
                        <div class="panel-body">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
                                     style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                                    <i class="fas fa-user text-white text-2xl"></i>
                                </div>
                                <div class="min-w-0">
                                    <h2 class="text-xl font-extrabold text-ink truncate">
                                        ${escapeHtml(state.currentUser || '')}
                                    </h2>
                                    <p class="text-mute text-sm">
                                        Группа ${escapeHtml(meta.group || '').replace('-', '.')}
                                    </p>
                                </div>
                            </div>

                            <div class="p-5 rounded-2xl" style="background:var(--cream-50); border:1px solid var(--line);">
                                <div class="flex items-center justify-between mb-3">
                                    <span class="text-xs uppercase tracking-wider font-bold" style="color: var(--mute);">Опыт</span>
                                    <span class="font-extrabold" id="profileXpValue" style="font-size: 1.8rem; color: var(--rose-500); line-height: 1;">
                                        ${state.experience} <span style="font-size: .9rem;">XP</span>
                                    </span>
                                </div>
                                <div class="progress">
                                    <div class="progress-bar" id="profileXpBar" style="width:${progress}%"></div>
                                </div>
                                <div class="text-xs text-mute mt-2" id="profileXpText">
                                    ${state.experience} / 500 XP до следующего уровня
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="md:col-span-2">
                    <div class="panel">
                        <div class="panel-header">
                            <h3 class="flex items-center gap-2">
                                <i class="fas fa-key" style="color: var(--rose-400);"></i> Смена пароля
                            </h3>
                        </div>
                        <div class="panel-body">
                            <form id="changePasswordForm" class="space-y-4">
                                <div id="changePassError" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>
                                <div id="changePassSuccess" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);"></div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Текущий пароль</label>
                                    <input type="password" id="currentPassword" class="form-input"
                                           placeholder="Введите текущий пароль" required />
                                </div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Новый пароль</label>
                                    <input type="password" id="newPassword" class="form-input"
                                           placeholder="Минимум 6 символов" required />
                                </div>

                                <button type="submit" class="btn btn-primary btn-block">
                                    <i class="fas fa-save"></i> Обновить пароль
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>

            <div class="panel mt-6">
                <div class="panel-header">
                    <h3 class="flex items-center gap-2" style="margin:0;">
                        <i class="fas fa-clipboard-list" style="color: var(--rose-400);"></i>
                        Журнал (баллы и оценка)
                    </h3>
                </div>
                <div class="panel-body" id="studentJournal">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div>
            </div>
        </div>
    `;
}

// Загрузка профиля + журнала (обновляет XP в DOM)
async function loadProfilePage() {
    const profRes = await api('/api/profile');
    if (profRes.ok) {
        state.experience = Number(profRes.data.experience) || 0;
        state.userMeta = {
            course: profRes.data.course,
            semester: profRes.data.semester,
            group: profRes.data.group_label
        };
        const xpEl = document.getElementById('profileXpValue');
        if (xpEl) xpEl.innerHTML = `${state.experience} <span style="font-size: .9rem;">XP</span>`;
        const barEl = document.getElementById('profileXpBar');
        if (barEl) barEl.style.width = Math.min(100, (state.experience / 500) * 100) + '%';
        const txtEl = document.getElementById('profileXpText');
        if (txtEl) txtEl.textContent = `${state.experience} / 500 XP до следующего уровня`;
    }
    await loadStudentJournal();
}

async function loadStudentJournal() {
    const c = document.getElementById('studentJournal');
    if (!c) return;

    const { ok, data } = await api('/api/profile/journal');
    if (!ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить журнал</div>';
        return;
    }

    const { total_points, grade, entries, journal_total, activity_total } = data;

    c.innerHTML = `
        <div class="flex items-center gap-3 mb-4 flex-wrap">
            <span class="badge badge-rose" style="padding:8px 14px; font-size:14px;">
                <i class="fas fa-star"></i> ${total_points} балл.
            </span>
            <span class="badge badge-mint" style="padding:8px 14px; font-size:14px;">
                <i class="fas fa-medal"></i> Оценка: ${grade}
            </span>
            <span class="badge badge-lav" style="padding:8px 14px; font-size:12px;">
                Журнал: ${journal_total} · Активности: ${activity_total}
            </span>
        </div>
        ${entries.length ? `
            <div class="overflow-x-auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Баллы</th>
                            <th>Тип</th>
                            <th>Комментарий</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${entries.map(e => `
                            <tr>
                                <td class="text-xs text-mute">${escapeHtml(formatLessonDate(e.lesson_date || e.created_at))}</td>
                                <td>
                                    <span class="badge ${e.type === 'visit' ? 'badge-mint' : e.type === 'absent' ? 'badge-neutral' : 'badge-rose'}">
                                        ${e.type === 'absent' ? 'н' : `${e.points > 0 ? '+' : ''}${e.points}`}
                                    </span>
                                </td>
                                <td class="text-xs text-mute">
                                    ${e.type === 'visit' ? 'Посещение' : e.type === 'absent' ? 'Пропуск' : 'Активность'}
                                </td>
                                <td>${escapeHtml(e.comment || '—')}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        ` : '<div class="text-mute">Записей пока нет</div>'}
    `;
}

// ============ МАТЕРИАЛЫ СТУДЕНТА ============
function renderMaterialsPage() {
    const isCipherAllowed = state.userMeta && state.userMeta.group === '3-1';

    const filterBtn = (type, icon, label) => `
        <button onclick="setFilter('${type}')"
                class="tab-btn ${state.activityFilter === type ? 'active' : ''}">
            <i class="fas ${icon}"></i> ${label}
        </button>
    `;

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-book-open"></i></div>
                <div class="page-header-text grow">
                    <h1>Учебный материал</h1>
                    <p>Группа ${state.userMeta ? escapeHtml(state.userMeta.group).replace('-', '.') : ''}</p>
                </div>
                <div class="chip" style="background: var(--rose-50); border-color: var(--rose-200); color: var(--rose-600); font-weight: 700; padding: 8px 14px;">
                    <i class="fas fa-star"></i> ${state.experience} XP
                </div>
            </div>

            <section class="page-section">
                <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                         style="background:var(--lav-100); color:var(--lav-500);">
                        <i class="fas fa-book"></i>
                    </div>
                    <h2 style="margin:0;">Теория</h2>
                </div>
                <div id="lecturesList"
                     class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                    ${skeletonCards(6)}
                </div>
            </section>

            <section class="page-section">
                <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-tasks"></i>
                        </div>
                        <h2 style="margin:0;">Активности</h2>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 mb-6" id="activityFilters">
                    ${filterBtn('all', 'fa-th-large', 'Все')}
                    ${filterBtn('custom', 'fa-pen-fancy', 'Задачи')}
                    ${isCipherAllowed ? filterBtn('cipher', 'fa-key', 'Шифры') : ''}
                    ${filterBtn('quiz', 'fa-question', 'Квизы')}
                    ${filterBtn('test', 'fa-square-check', 'Тесты')}
                    ${filterBtn('game', 'fa-dice', 'Своя игра')}
                </div>

                <div id="activitiesGrid"
                     class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                    ${skeletonCards(5)}
                </div>
            </section>
        </div>
    `;
}

async function loadMaterials() {
    if (!state.userMeta) return;

    const [lecRes, actRes, profRes] = await Promise.all([
        api(`/api/lectures?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api(`/api/activities?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api('/api/profile')
    ]);

    if (profRes.ok) {
        state.experience = Number(profRes.data.experience) || 0;
    }

    const lecContainer = document.getElementById('lecturesList');
    if (lecContainer) {
        if (!lecRes.ok || !lecRes.data.length) {
            lecContainer.innerHTML = emptyState(
                'fa-book',
                'Лекций пока нет',
                'Преподаватель ещё не добавил теоретический материал'
            );
        } else {
            lecContainer.innerHTML = lecRes.data.map(l => {
                const hasFile = Number(l.has_file) === 1 || !!l.file_name;
                const fIcon = l.file_name
                    ? getFileIcon(l.file_name)
                    : { icon: 'fa-file-alt', color: 'text-lav-600', bg: 'bg-lav-50' };
                const label = hasFile ? 'PDF' : 'Текст';

                return `
                    <button onclick="openLecture(${l.id})"
                            class="tile-card text-left"
                            style="background:var(--lav-50); border:1px solid var(--lav-200); min-height: 140px;">
                        <div class="flex justify-between items-start z-10 relative">
                            <div class="tile-icon" style="background:var(--lav-100); color:var(--lav-500);">
                                <i class="fas ${fIcon.icon}"></i>
                            </div>
                            <span class="badge badge-lav">${label}</span>
                        </div>
                        <div class="z-10 relative">
                            <h3 class="font-bold text-ink text-sm line-clamp-2 leading-snug" style="margin:0;">
                                ${escapeHtml(l.title)}
                            </h3>
                        </div>
                    </button>
                `;
            }).join('');
        }
    }

    _allActivities = actRes.ok ? actRes.data : [];
    renderActivityGrid();
}

async function openLecture(id) {
    const { ok, data } = await api(`/api/lectures/${id}`);
    if (!ok) {
        alert('Не удалось загрузить лекцию');
        return;
    }
    if (data.file_name) {
        const fileUrl = `/lectures/${encodeURIComponent(data.file_name)}`;
        showLectureModal(data.title, fileUrl, null, data.file_name);
    } else {
        showLectureModal(data.title, null, data.content || 'Без текста', null);
    }
}

function showLectureModal(title, pdfUrl, textContent, fileName) {
    closeLectureModal();

    const modal = document.createElement('div');
    modal.id = 'lectureModal';

    const bodyHtml = pdfUrl
        ? `
            <div id="pdfContainer"
                 class="modal-body flex flex-col items-center gap-6 relative"
                 style="background:var(--cream-100);">
                <div class="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
                     id="pdfLoader">
                    <div class="card px-5 py-3 flex items-center gap-2 font-medium text-ink">
                        <i class="fas fa-spinner fa-spin" style="color:var(--rose-400);"></i>
                        Загрузка лекции...
                    </div>
                </div>
            </div>`
        : `<div class="modal-body"><p class="text-ink whitespace-pre-wrap leading-relaxed text-lg" style="margin:0;">${escapeHtml(textContent)}</p></div>`;

    const actionsHtml = pdfUrl
        ? `
            <a href="${pdfUrl}" download="${escapeHtml(fileName || 'lecture.pdf')}"
               class="btn btn-secondary btn-sm">
                <i class="fas fa-download"></i> Скачать
            </a>
            <a href="${pdfUrl}" target="_blank" rel="noopener"
               class="btn btn-secondary btn-sm">
                <i class="fas fa-external-link-alt"></i> Открыть
            </a>` : '';

    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeLectureModal()">
            <div class="modal" style="max-width:1024px; height:92vh;">
                <div class="modal-header">
                    <h2 class="truncate" style="margin:0;">${escapeHtml(title)}</h2>
                    <div class="flex items-center gap-2 shrink-0">
                        ${actionsHtml}
                        <button onclick="closeLectureModal()" class="btn-icon" title="Закрыть">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                <div class="flex-1 flex flex-col overflow-hidden">
                    ${bodyHtml}
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    if (pdfUrl) renderPdfInModal(pdfUrl);
}

async function renderPdfInModal(url) {
    const container = document.getElementById('pdfContainer');
    const loader = document.getElementById('pdfLoader');
    if (!container || !window.pdfjsLib) return;

    try {
        const pdf = await pdfjsLib.getDocument(url).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            canvas.className = 'max-w-full h-auto bg-white shadow-md rounded-lg';
            container.appendChild(canvas);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            if (i === 1 && loader) loader.style.display = 'none';
        }
    } catch (error) {
        if (loader) {
            loader.innerHTML = `
                <div class="card px-4 py-3 font-bold" style="color:var(--coral-500);">
                    <i class="fas fa-exclamation-triangle mr-2"></i>
                    Ошибка отображения PDF
                </div>`;
        }
    }
}

function closeLectureModal() {
    const m = document.getElementById('lectureModal');
    if (m) m.remove();
}

function setFilter(type) {
    state.activityFilter = type;
    document.querySelectorAll('#activityFilters .tab-btn').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes(`'${type}'`)) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    renderActivityGrid();
}

function renderActivityGrid() {
    const grid = document.getElementById('activitiesGrid');
    if (!grid) return;

    let filtered = _allActivities;
    if (state.activityFilter !== 'all') {
        filtered = _allActivities.filter(a => a.type === state.activityFilter);
    }

    if (!filtered.length) {
        grid.innerHTML = emptyState('fa-inbox', 'В этой категории пока пусто', 'Попробуйте выбрать другой фильтр');
        return;
    }

    grid.innerHTML = filtered.map(a => {
        const cfg = TYPE_CONFIG[a.type] || TYPE_CONFIG.custom;
        const fileIcon = getFileIcon(a.file_name);
        const isCompleted = Number(a.completed) === 1;

        return `
            <button onclick="navigate('activity', {id: ${a.id}})"
                    class="tile-card ${cfg.bg} ${cfg.border} border ${cfg.text} text-left">
                <div class="flex justify-between items-start z-10 relative">
                    <div class="tile-icon ${cfg.iconBg} shadow-sm">
                        <i class="fas ${cfg.icon}"></i>
                    </div>
                    <div class="flex items-center gap-1">
                        ${fileIcon ? `<div class="text-xl ${fileIcon.color}"><i class="fas ${fileIcon.icon}"></i></div>` : ''}
                        ${isCompleted ? `
                        <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm">
                            <i class="fas fa-check text-xs" style="color:var(--mint-500);"></i>
                        </div>` : ''}
                    </div>
                </div>

                <div class="z-10 relative">
                    <span class="text-[10px] uppercase tracking-wider font-bold opacity-70">${cfg.label}</span>
                    <h3 class="font-bold text-ink text-sm mt-1 line-clamp-2 leading-snug" style="margin:0;">
                        ${escapeHtml(a.title)}
                    </h3>
                    <div class="mt-2 inline-flex items-center gap-1 text-[11px] font-bold bg-white/80 rounded-full px-2 py-1 text-ink">
                        <i class="fas fa-star text-peach-400"></i> ${a.xp || 10} XP
                    </div>
                </div>
            </button>
        `;
    }).join('');
}

// ============ СТРАНИЦА АКТИВНОСТИ (СТУДЕНТ) ============
function renderActivityPage() {
    return `
        <div class="page-wrap fade-in" style="max-width: 960px;">
            <button onclick="navigate('materials')" class="btn btn-ghost btn-sm mb-4">
                <i class="fas fa-arrow-left"></i> Назад к материалам
            </button>
            <div id="activityContent">
                <div class="panel">
                    <div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                        <div class="skeleton skeleton-line mt-4" style="width:70%;"></div>
                        <div class="skeleton skeleton-line" style="width:90%;"></div>
                        <div class="skeleton skeleton-line short"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

async function loadActivity() {
    if (!state.activityId) { navigate('materials'); return; }

    const { ok, data } = await api(`/api/activities/${state.activityId}`);
    const container = document.getElementById('activityContent');
    if (!container) return;

    if (!ok) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-3"></i>
                <div class="font-bold">Не удалось загрузить активность</div>
            </div>`;
        return;
    }

    const cfg = TYPE_CONFIG[data.type] || TYPE_CONFIG.custom;
    const fileIcon = data.file_name ? getFileIcon(data.file_name) : null;
    const isTest = data.type === 'test' || data.type === 'quiz';
    const isCustom = data.type === 'custom';

    let downloadBtn = '';
    if (data.file_data && data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-2xl flex items-center justify-between gap-4 flex-wrap"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                         style="background:var(--lav-50); color:var(--lav-500);">
                        <i class="fas ${fileIcon.icon}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Прикрепленный файл</div>
                    </div>
                </div>
                <a href="data:application/octet-stream;base64,${data.file_data}"
                   download="${escapeHtml(data.file_name)}"
                   class="btn btn-secondary btn-sm shrink-0">
                    <i class="fas fa-download"></i> Скачать
                </a>
            </div>`;
    } else if (data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-2xl flex items-center justify-between gap-4 flex-wrap"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                         style="background:var(--lav-50); color:var(--lav-500);">
                        <i class="fas ${fileIcon.icon}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Файл из папки tasks</div>
                    </div>
                </div>
                <a href="/tasks/${encodeURIComponent(data.file_name)}"
                   target="_blank"
                   class="btn btn-secondary btn-sm shrink-0">
                    <i class="fas fa-download"></i> Скачать
                </a>
            </div>`;
    }

    let photoBlock = '';
    if (isCustom) {
        photoBlock = `
            <div class="mt-6 p-4 rounded-2xl"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <h3 class="font-bold text-ink mb-3 flex items-center gap-2">
                    <i class="fas fa-camera" style="color:var(--rose-400);"></i> Фото решения
                </h3>
                <div id="photosList" class="flex flex-wrap gap-2 mb-2"></div>
                <div class="text-sm text-mute">Фото можно прикрепить при отправке ответа.</div>
            </div>`;
    }

    let actionHtml = '';

    if (isTest) {
        const alreadyNote = data.completed
            ? `<div class="mb-4 p-3 rounded-xl text-sm"
                    style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                   <i class="fas fa-info-circle mr-1"></i>
                   Вы уже проходили этот тест. Повторное прохождение не начисляет XP.
               </div>` : '';

        const timerHtml =
            data.type === 'quiz' && data.time_limit
                ? `<div class="mb-4 p-3 rounded-xl text-center font-bold text-xl"
                        style="background:var(--rose-50); border:1px solid var(--rose-200); color:var(--rose-600);">
                       Осталось: <span id="quizTimer">--:--</span>
                   </div>` : '';

        const questionsHtml = data.questions.map((q, i) => {
            const isText = (q.question_type || 'choice') === 'text';
            let body = '';
            if (isText) {
                body = `<textarea name="q_${q.id}" rows="2" class="form-textarea" placeholder="Введите ответ"></textarea>`;
            } else {
                body = (q.options || []).map((opt, optIdx) => `
                    <label class="flex items-center gap-3 p-3 rounded-xl cursor-pointer transition"
                           style="background:var(--white); border:1px solid var(--line);">
                        <input type="radio" name="q_${q.id}" value="${optIdx}" class="form-radio" />
                        <span class="text-ink">${escapeHtml(opt)}</span>
                    </label>`).join('');
            }
            return `
                <div class="p-4 rounded-xl" style="background:var(--cream-50); border:1px solid var(--line);">
                    <div class="font-bold text-ink mb-3 text-lg">
                        <span class="chip" style="margin-right:8px;">#${i + 1}</span> ${escapeHtml(q.text)}
                    </div>
                    <div class="space-y-2">${body}</div>
                </div>`;
        }).join('');

        actionHtml = `
            ${alreadyNote}
            <div class="flex justify-end mb-2">
                <button onclick="toggleTestFullscreen()" class="btn btn-secondary btn-sm">
                    <i class="fas fa-expand"></i> На весь экран
                </button>
            </div>
            <div id="testFullscreenContainer" class="bg-white rounded-xl p-4">
                ${timerHtml}
                <div class="space-y-4" id="testQuestions">${questionsHtml}</div>
            </div>
            <button onclick="submitTestAnswers()" class="btn btn-primary btn-lg btn-block mt-4">
                <i class="fas fa-paper-plane"></i> Отправить ответы
            </button>
            <div id="testResult" class="mt-4"></div>`;
    } else if (data.completed) {
        actionHtml = `
            <div class="flex items-center gap-3 font-bold text-lg p-4 rounded-2xl"
                 style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                <i class="fas fa-check-circle text-2xl"></i>
                Задача решена
            </div>`;
    } else if (isCustom) {
        actionHtml = `
            <div class="form-group">
                <label class="form-label">Введите ответ:</label>
                <input type="text" id="customAnswerInput" class="form-input" placeholder="Ваш ответ" />
            </div>
            <div class="form-group">
                <label class="form-label">Фото решения (необязательно):</label>
                <input type="file" id="taskPhotoInput" accept="image/*" multiple
                       class="form-input" style="padding: 8px 12px; font-size: 13px;" />
            </div>
            <button onclick="submitCustomTask()" class="btn btn-primary btn-lg btn-block">
                <i class="fas fa-paper-plane"></i> Отправить ответ
            </button>
            <div id="customAnswerResult" class="mt-4"></div>`;
    } else {
        actionHtml = `
            <button onclick="completeActivity()" class="btn btn-primary btn-lg btn-block">
                <i class="fas fa-check"></i> Отметить как выполненное
            </button>`;
    }

    container.innerHTML = `
        <div class="panel">
            <div class="p-6 sm:p-8"
                 style="border-bottom:1px solid var(--line); background: linear-gradient(135deg, var(--cream-50), #ffffff);">
                <div class="inline-flex items-center gap-2 mb-3">
                    <span class="badge ${cfg.badge}"><i class="fas ${cfg.icon}"></i> ${cfg.label}</span>
                    <span class="badge badge-rose"><i class="fas fa-star"></i> ${data.xp || 10} XP</span>
                </div>
                <h1 style="margin:0; font-size: 1.9rem;">${escapeHtml(data.title)}</h1>
            </div>
            <div class="p-6 sm:p-8">
                <p class="text-ink whitespace-pre-wrap leading-relaxed" style="font-size: 1.05rem; margin:0;">
                    ${escapeHtml(data.description || 'Без описания')}
                </p>
                ${downloadBtn}
                ${photoBlock}
                <div class="mt-8 pt-6" style="border-top:1px solid var(--line);" id="activityAction">
                    ${actionHtml}
                </div>
            </div>
        </div>`;

    if (data.type === 'quiz' && data.time_limit) startQuizTimer(data.time_limit);
    if (isCustom) loadTaskPhotos();
}

function toggleTestFullscreen() {
    const el = document.getElementById('testFullscreenContainer');
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
}

function startQuizTimer(seconds) {
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    quizTimeLeft = seconds;
    const timerEl = document.getElementById('quizTimer');
    if (timerEl) timerEl.textContent = formatTime(quizTimeLeft);
    quizTimerInterval = setInterval(() => {
        quizTimeLeft--;
        if (timerEl) timerEl.textContent = formatTime(quizTimeLeft);
        if (quizTimeLeft <= 0) {
            clearInterval(quizTimerInterval);
            quizTimerInterval = null;
            submitTestAnswers(true);
        }
    }, 1000);
}

async function submitTestAnswers(auto = false) {
    if (quizTimerInterval) { clearInterval(quizTimerInterval); quizTimerInterval = null; }

    const data = await api(`/api/activities/${state.activityId}`);
    if (!data.ok) return;

    const answers = data.data.questions.map(q => {
        const isText = (q.question_type || 'choice') === 'text';
        if (isText) {
            const el = document.querySelector(`[name="q_${q.id}"]`);
            return { id: q.id, answer: el ? el.value.trim() : '' };
        }
        const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
        return { id: q.id, answer: checked ? Number(checked.value) : -1 };
    });

    if (!auto) {
        const hasEmpty = answers.some(a => a.answer === -1 || a.answer === '' || a.answer === null);
        if (hasEmpty) { alert('Ответьте на все вопросы!'); return; }
    }

    const elapsed = data.data.time_limit ? data.data.time_limit - quizTimeLeft : undefined;

    const res = await api(`/api/activities/${state.activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ answers, elapsed })
    });

    const resultDiv = document.getElementById('testResult');
    const actionDiv = document.getElementById('activityAction');

    if (!res.ok) {
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="p-5 rounded-2xl text-center"
                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);">
                    <div class="font-bold text-lg mb-1">${res.data.message || 'Тест не пройден'}</div>
                    <div>Правильных ответов: <strong>${res.data.score || 0}%</strong> (нужно 70%)</div>
                    <button onclick="submitTestAnswers()" class="btn btn-danger mt-3">
                        <i class="fas fa-redo"></i> Попробовать снова
                    </button>
                </div>`;
        }
    } else {
        if (res.data.xp) state.experience += Number(res.data.xp) || 0;
        if (actionDiv) {
            actionDiv.innerHTML = `
                <div class="flex flex-col items-center gap-3 py-6 rounded-2xl"
                     style="background:var(--mint-50); border:1px solid var(--mint-200);">
                    <div style="font-size: 3.5rem;">🎉</div>
                    <div class="font-extrabold text-lg" style="color: var(--mint-500);">
                        ${res.data.already ? 'Вы уже проходили этот тест' : `+${res.data.xp} XP · Результат: ${res.data.score}%`}
                    </div>
                    <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                        <i class="fas fa-check-circle"></i> Тест пройден
                    </div>
                </div>`;
        }
    }
}

async function submitCustomTask() {
    const input = document.getElementById('customAnswerInput');
    const answer = input ? input.value.trim() : '';
    if (!answer) { alert('Введите ответ'); return; }

    const res = await api(`/api/activities/${state.activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ answer })
    });

    const resultDiv = document.getElementById('customAnswerResult');
    const actionDiv = document.getElementById('activityAction');

    if (!res.ok) {
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="p-4 rounded-xl text-center"
                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);">
                    <i class="fas fa-times-circle mr-1"></i> ${res.data.message || 'Неверный ответ'}
                </div>`;
        }
        return;
    }

    const photoInput = document.getElementById('taskPhotoInput');
    if (photoInput && photoInput.files.length) await uploadTaskPhotosFromInput(photoInput);

    state.experience += Number(res.data.xp) || 0;

    if (actionDiv) {
        actionDiv.innerHTML = `
            <div class="flex flex-col items-center gap-3 py-6 rounded-2xl"
                 style="background:var(--mint-50); border:1px solid var(--mint-200);">
                <div style="font-size: 3.5rem;">🎉</div>
                <div class="font-extrabold text-lg" style="color: var(--mint-500);">+${res.data.xp} XP</div>
                <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                    <i class="fas fa-check-circle"></i> Задача решена
                </div>
            </div>`;
    }
    loadTaskPhotos();
}

async function uploadTaskPhotosFromInput(input) {
    if (!input || !input.files.length) return;
    if (input.files.length > 5) { alert('Максимум 5 фото за раз'); return; }
    const photos = [];
    for (const file of input.files) {
        if (file.size > 8 * 1024 * 1024) { alert('Фото слишком большое (макс 8 МБ)'); return; }
        const base64 = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(file);
        });
        photos.push({ name: file.name, data: base64 });
    }
    await api(`/api/activities/${state.activityId}/photos`, {
        method: 'POST',
        body: JSON.stringify({ photos })
    });
    input.value = '';
}

async function completeActivity() {
    const { ok, data } = await api(`/api/activities/${state.activityId}/complete`, { method: 'POST' });
    if (!ok) { alert(data.message || 'Ошибка'); return; }
    const action = document.getElementById('activityAction');
    if (data.already) {
        if (action) {
            action.innerHTML = `
                <div class="flex items-center gap-3 font-bold text-lg p-4 rounded-2xl"
                     style="background:var(--cream-100); color:var(--mute);">
                    <i class="fas fa-check-circle text-2xl"></i>
                    Вы уже выполнили это задание
                </div>`;
        }
        return;
    }
    state.experience += Number(data.xp) || 0;
    if (action) {
        action.innerHTML = `
            <div class="flex flex-col items-center gap-3 py-6 rounded-2xl"
                 style="background:var(--mint-50); border:1px solid var(--mint-200);">
                <div style="font-size: 3.5rem;">🎉</div>
                <div class="font-extrabold text-lg" style="color: var(--mint-500);">+${data.xp} XP</div>
                <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                    <i class="fas fa-check-circle"></i> Задача решена
                </div>
            </div>`;
    }
}

async function loadTaskPhotos() {
    const res = await api(`/api/activities/${state.activityId}/photos`);
    const list = document.getElementById('photosList');
    if (!list) return;
    if (!res.ok || !res.data.photos || !res.data.photos.length) {
        list.innerHTML = '<span class="text-xs text-mute">Фото пока нет</span>';
        return;
    }
    list.innerHTML = res.data.photos.map(p => `
        <img src="data:image/jpeg;base64,${p.photo_data}"
             alt="${escapeHtml(p.photo_name)}"
             class="photo-thumb"
             onclick="openPhotoModal(this.src)" />
    `).join('');
}

// ============ РЕЙТИНГ ============
function renderLeaderboardPage() {
    return `
        <div class="page-wrap fade-in" style="max-width: 780px;">
            <div class="page-header">
                <div class="page-header-icon" style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); color: #fff;">
                    <i class="fas fa-trophy"></i>
                </div>
                <div class="page-header-text">
                    <h1>Рейтинг группы</h1>
                    <p>Топ-10 студентов по опыту</p>
                </div>
            </div>
            <div id="leaderboardList" class="space-y-3">
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:30%;"></div></div>
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:40%;"></div></div>
            </div>
        </div>
    `;
}

async function loadLeaderboard() {
    const { ok, data } = await api('/api/leaderboard');
    const container = document.getElementById('leaderboardList');
    if (!container) return;

    if (!ok || !data.leaders) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить рейтинг</div>
            </div>`;
        return;
    }
    if (!data.leaders.length) {
        container.innerHTML = emptyState('fa-users', 'Пока никого нет', 'В вашей группе ещё нет студентов с опытом');
        return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    container.innerHTML = data.leaders.map((l, i) => {
        const isMe = Number(l.id) === Number(state.userId);
        return `
            <div class="card p-4 flex items-center gap-4"
                 style="${isMe ? 'border-color:var(--rose-300); background: linear-gradient(135deg, var(--rose-50), #fff); box-shadow: 0 8px 24px -8px rgba(236,72,153,.35);' : ''}">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-lg shrink-0"
                     style="${i < 3 ? 'background: linear-gradient(135deg, var(--rose-100), var(--rose-200)); color:var(--rose-600);' : 'background:var(--cream-100); color:var(--mute);'}">
                    ${i < 3 ? medals[i] : i + 1}
                </div>
                <div class="grow">
                    <div class="font-bold text-ink truncate flex items-center gap-2">
                        ${escapeHtml(l.username)}
                        ${isMe ? '<span class="badge badge-rose">Ты</span>' : ''}
                    </div>
                </div>
                <div class="text-right shrink-0">
                    <div class="font-extrabold text-lg" style="color:var(--rose-500); line-height:1;">${l.experience}</div>
                    <div class="text-[10px] uppercase tracking-wider text-mute font-bold">XP</div>
                </div>
            </div>`;
    }).join('');
}

// ============ ПРЕПОДАВАТЕЛЬ: КАБИНЕТ ============
function renderTeacherHome() {
    const quickBtn = (page, icon, title, subtitle, tone) => `
        <button onclick="navigate('${page}')"
                class="p-5 rounded-2xl text-left transition flex flex-col gap-2"
                style="background: ${tone.bg}; border: 1px solid ${tone.border}; cursor:pointer;">
            <div class="w-11 h-11 rounded-xl flex items-center justify-center"
                 style="background: ${tone.iconBg}; color: ${tone.iconColor};">
                <i class="fas ${icon}"></i>
            </div>
            <div class="font-bold text-ink">${title}</div>
            <div class="text-xs text-mute">${subtitle}</div>
        </button>`;

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-user-circle"></i></div>
                <div class="page-header-text">
                    <h1>Личный кабинет</h1>
                    <p>Статистика и настройки аккаунта преподавателя</p>
                </div>
            </div>

            <div class="grid md:grid-cols-5 gap-6">
                <div class="md:col-span-3 space-y-6">
                    <div class="panel">
                        <div class="panel-body">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
                                     style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                                    <i class="fas fa-chalkboard-teacher text-white text-2xl"></i>
                                </div>
                                <div class="min-w-0">
                                    <h2 class="text-xl font-extrabold text-ink truncate">
                                        ${escapeHtml(state.currentUser || '')}
                                    </h2>
                                    <p class="text-mute text-sm">Преподаватель</p>
                                </div>
                            </div>

                            <div id="teacherHomeStats" class="grid grid-cols-2 gap-4">
                                <div class="stat-tile">
                                    <div class="stat-label">Всего студентов</div>
                                    <div class="stat-value">–</div>
                                </div>
                                <div class="stat-tile">
                                    <div class="stat-label">Групп</div>
                                    <div class="stat-value">–</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3" style="margin-bottom: 12px;">
                            Быстрый переход
                        </h3>
                        <div class="grid grid-cols-2 gap-4">
                            ${quickBtn('teacher-students', 'fa-clipboard-list', 'Журнал', 'Посещения и баллы', {
                                bg: 'var(--lav-50)', border: 'var(--lav-200)',
                                iconBg: 'var(--lav-100)', iconColor: 'var(--lav-500)'
                            })}
                            ${quickBtn('teacher-materials', 'fa-book', 'Материалы', 'Лекции и задачи', {
                                bg: 'var(--rose-50)', border: 'var(--rose-200)',
                                iconBg: 'var(--rose-100)', iconColor: 'var(--rose-500)'
                            })}
                            ${quickBtn('teacher-submissions', 'fa-camera', 'Проверка работ', 'Фото решений', {
                                bg: 'var(--cream-50)', border: 'var(--line)',
                                iconBg: 'var(--cream-200)', iconColor: 'var(--mute)'
                            })}
                        </div>
                    </div>
                </div>

                <div class="md:col-span-2">
                    <div class="panel">
                        <div class="panel-header">
                            <h3 class="flex items-center gap-2" style="margin:0;">
                                <i class="fas fa-key" style="color:var(--rose-400);"></i> Смена пароля
                            </h3>
                        </div>
                        <div class="panel-body">
                            <form id="teacherPasswordForm" class="space-y-4">
                                <div id="teacherPassError" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>
                                <div id="teacherPassSuccess" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);"></div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Текущий пароль</label>
                                    <input type="password" id="teacherCurrentPassword" class="form-input"
                                           placeholder="Введите текущий пароль" required />
                                </div>
                                <div class="form-group mb-0">
                                    <label class="form-label">Новый пароль</label>
                                    <input type="password" id="teacherNewPassword" class="form-input"
                                           placeholder="Минимум 6 символов" required />
                                </div>

                                <button type="submit" class="btn btn-primary btn-block">
                                    <i class="fas fa-save"></i> Обновить пароль
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

async function loadTeacherHomeStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const c = document.getElementById('teacherHomeStats');
    if (!c) return;
    c.innerHTML = `
        <div class="stat-tile">
            <div class="stat-label">Всего студентов</div>
            <div class="stat-value">${data.total || 0}</div>
        </div>
        <div class="stat-tile">
            <div class="stat-label">Групп</div>
            <div class="stat-value">${(data.groups || []).length}</div>
        </div>`;
}

// ============ ЖУРНАЛ (преподаватель) ============
function renderTeacherStudents() {
    const groups = ['3-1', '3-2', '4-1'];
    const activeGroup = state.teacherGroupFilter || '3-1';

    const tabsHtml = groups.map(g => `
        <button onclick="setJournalGroup('${g}')"
                data-group="${g}"
                class="tab-btn journal-group-tab ${activeGroup === g ? 'active' : ''}">
            <i class="fas fa-users"></i> Группа ${g.replace('-', '.')}
        </button>
    `).join('');

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon">
                    <i class="fas fa-clipboard-list"></i>
                </div>
                <div class="page-header-text grow">
                    <h1>Журнал</h1>
                    <p>Даты занятий и отметки студентов</p>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <button onclick="openAddLessonDatesModal()" class="btn btn-primary btn-sm">
                        <i class="fas fa-calendar-plus"></i> Добавить даты занятий
                    </button>
                    <button onclick="navigate('teacher-materials')" class="btn btn-secondary btn-sm">
                        <i class="fas fa-book"></i> К материалам
                    </button>
                </div>
            </div>

            <div class="flex gap-2 mb-6 flex-wrap">${tabsHtml}</div>

            <div id="journalContent">
                <div class="panel">
                    <div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:50%;"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function setJournalGroup(group) {
    state.teacherGroupFilter = group;
    state.journalGroup = group;
    document.querySelectorAll('.journal-group-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    loadJournal(group);
}

async function loadJournal(group) {
    const c = document.getElementById('journalContent');
    if (!c) return;
    state.journalGroup = group;

    const { ok, data } = await api(`/api/teacher/journal/${group}`);
    if (!ok) {
        c.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить журнал</div>
            </div>`;
        return;
    }

    _journalStudents = data.students || [];
    state.journalLessons = Array.isArray(data.lessons) ? data.lessons.slice().sort() : [];
    renderJournalTable(group);
}

function renderJournalTable(group) {
    const c = document.getElementById('journalContent');
    if (!c) return;

    const lessons = state.journalLessons || [];
    const sorted = [..._journalStudents].sort((a, b) =>
        String(a.username || '').localeCompare(String(b.username || ''), 'ru', { sensitivity: 'base' })
    );

    const monthGroups = [];
    for (const dateStr of lessons) {
        const [y, m] = dateStr.split('-').map(Number);
        const key = `${y}-${String(m).padStart(2, '0')}`;
        let grp = monthGroups.find(g => g.key === key);
        if (!grp) {
            grp = {
                key, year: y, month: m,
                title: `${MONTH_NAMES_RU[m - 1]} ${y}`,
                dates: []
            };
            monthGroups.push(grp);
        }
        grp.dates.push(dateStr);
    }

    if (!lessons.length && !sorted.length) {
        c.innerHTML = emptyState('fa-user-slash', 'Студентов нет', 'В этой группе пока никого нет');
        return;
    }

    const monthHeaders = monthGroups.map(g =>
        `<th colspan="${g.dates.length}" class="journal-month-th">${g.title}</th>`
    ).join('');

    const dateHeaders = monthGroups.map(g =>
        g.dates.map(d => {
            const day = d.slice(8, 10);
            return `
                <th class="journal-date-th" title="${formatLessonDate(d)}">
                    <span>${day}</span>
                    <button type="button"
                            class="journal-del-date"
                            onclick="deleteLessonDate('${group}', '${d}')"
                            title="Удалить колонку ${formatLessonDate(d)}">×</button>
                </th>`;
        }).join('')
    ).join('');

    const rowsHtml = sorted.map((s, i) => {
        const entriesByDate = {};
        for (const e of (s.entries || [])) {
            const d = e.lesson_date || (e.created_at ? String(e.created_at).slice(0, 10) : null);
            if (d) entriesByDate[d] = e;
        }

        const cellsHtml = monthGroups.map(g =>
            g.dates.map(d => {
                const entry = entriesByDate[d];
                let content = '';
                let cls = 'journal-cell';
                let titleText = `${s.username} · ${formatLessonDate(d)}`;

                if (entry) {
                    const isAbsent = entry.type === 'absent' || (Number(entry.points) === 0 && entry.comment === 'н');
                    if (isAbsent) {
                        content = '<span class="journal-mark-absent">н</span>';
                        cls += ' has-mark absent';
                    } else {
                        content = `<span class="journal-mark">${entry.points}</span>`;
                        cls += ' has-mark';
                    }
                } else {
                    content = '<span class="journal-mark-empty">·</span>';
                }

                const safeUsername = escapeHtml(s.username).replace(/'/g, "\\'");
                const entryId = entry ? Number(entry.id) : '';
                return `
                    <td class="${cls}" title="${titleText}"
                        onclick="openMarkModal(${s.id}, '${safeUsername}', '${d}', ${entryId || 'null'})">
                        ${content}
                    </td>`;
            }).join('')
        ).join('');

        return `
            <tr>
                <td class="journal-col-num">${i + 1}</td>
                <td class="journal-col-name">
                    <button type="button" class="journal-student-btn"
                            onclick="openStudentActivityModal(${s.id})"
                            title="Подробная активность студента">
                        ${escapeHtml(s.username)}
                    </button>
                </td>
                ${cellsHtml}
            </tr>`;
    }).join('');

    const tableHtml = lessons.length
        ? `
            <div class="journal-wrap">
                <table class="journal-table">
                    <thead>
                        <tr class="journal-head-top">
                            <th rowspan="2" class="journal-col-num">№</th>
                            <th rowspan="2" class="journal-col-name">Фамилия, имя обучающегося</th>
                            ${monthHeaders}
                        </tr>
                        <tr class="journal-head-dates">
                            ${dateHeaders}
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="${2 + lessons.length}" class="text-mute text-center" style="padding:24px;">Студентов нет</td></tr>`}
                    </tbody>
                </table>
            </div>`
        : `
            <div class="p-8 text-center">
                ${emptyState(
                    'fa-calendar-plus',
                    'Даты занятий ещё не добавлены',
                    'Нажмите «Добавить даты занятий», выберите дни в календаре — появятся колонки для выставления отметок.',
                    `<button onclick="openAddLessonDatesModal()" class="btn btn-primary">
                        <i class="fas fa-calendar-plus"></i> Добавить даты занятий
                    </button>`
                )}
            </div>`;

    c.innerHTML = `
        <div class="panel">
            <div class="panel-header flex-wrap">
                <h2 style="margin:0; font-size: 1.15rem;">
                    <i class="fas fa-clipboard-list mr-2"></i>
                    Группа ${group.replace('-', '.')}
                </h2>
                <div class="flex gap-2 flex-wrap">
                    <button onclick="openAddLessonDatesModal()" class="btn btn-primary btn-sm">
                        <i class="fas fa-calendar-plus"></i> Даты занятий
                    </button>
                    <button onclick="loadJournal('${group}')" class="btn btn-secondary btn-sm">
                        <i class="fas fa-sync-alt"></i> Обновить
                    </button>
                    <button onclick="cleanupGroup('${group}')" class="btn btn-danger btn-sm">
                        <i class="fas fa-trash"></i> Удалить группу
                    </button>
                </div>
            </div>
            <div class="panel-body" style="padding: 0;">
                ${tableHtml}
            </div>
        </div>
    `;
}

// ---- Выставление отметки ----
function openMarkModal(studentId, studentName, lessonDate, entryId) {
    document.getElementById('markModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'markModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 460px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-pen"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 style="margin:0; font-size:1.1rem;">Отметка</h2>
                            <div class="text-xs text-mute truncate">${escapeHtml(studentName)} · ${formatLessonDate(lessonDate)}</div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('markModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="modal-body space-y-4">
                    <div>
                        <label class="form-label">Балл / оценка</label>
                        <input type="number" id="markValueInput" class="form-input"
                               placeholder="Например: 5, 8, 10" min="-999" max="999" />
                    </div>

                    <div>
                        <div class="form-label">Быстрый выбор</div>
                        <div class="flex flex-wrap gap-2">
                            ${[1,2,3,4,5,6,7,8,9,10].map(n => `
                                <button type="button" onclick="setMarkInput(${n})"
                                        class="btn btn-secondary btn-sm" style="min-width:38px;">
                                    ${n}
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    <div>
                        <label class="form-label">Комментарий (необязательно)</label>
                        <input type="text" id="markCommentInput" class="form-input"
                               placeholder="Например: работа на уроке, ответ у доски" />
                    </div>
                </div>

                <div class="modal-footer" style="justify-content: space-between;">
                    <div>
                        <button type="button" onclick="saveMark(${studentId}, '${lessonDate}', 'absent')"
                                class="btn btn-secondary"
                                title="Отметить пропуск буквой «н»">
                            <i class="fas fa-user-slash"></i> Н (пропуск)
                        </button>
                        ${entryId ? `
                        <button type="button" onclick="deleteMarkEntry(${entryId}, ${studentId})"
                                class="btn btn-danger">
                            <i class="fas fa-trash"></i>
                        </button>` : ''}
                    </div>
                    <div class="flex gap-2">
                        <button type="button" class="btn btn-secondary"
                                onclick="document.getElementById('markModal').remove()">
                            Отмена
                        </button>
                        <button type="button" onclick="saveMarkFromInput(${studentId}, '${lessonDate}')"
                                class="btn btn-primary">
                            <i class="fas fa-save"></i> Сохранить
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('markValueInput')?.focus(), 50);
}

function setMarkInput(val) {
    const inp = document.getElementById('markValueInput');
    if (inp) inp.value = val;
}

async function saveMarkFromInput(studentId, lessonDate) {
    const inp = document.getElementById('markValueInput');
    const commentInp = document.getElementById('markCommentInput');
    const val = inp ? inp.value.trim() : '';
    if (!val || isNaN(Number(val))) {
        alert('Введите число (или нажмите «Н» для пропуска)');
        return;
    }
    const points = Number(val);
    const comment = commentInp ? commentInp.value.trim() : '';
    await saveMark(studentId, lessonDate, 'grade', points, comment);
}

async function saveMark(studentId, lessonDate, type, pointsOverride, commentOverride) {
    let points = pointsOverride;
    let comment = commentOverride;

    if (type === 'absent') {
        points = 0;
        comment = 'н';
    }

    const res = await api('/api/teacher/journal', {
        method: 'POST',
        body: JSON.stringify({
            studentId,
            lesson_date: lessonDate,
            points,
            type,
            comment: comment || null
        })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка сохранения');
        return;
    }

    document.getElementById('markModal')?.remove();
    await loadJournal(state.journalGroup);
}

async function deleteMarkEntry(entryId, studentId) {
    const res = await api(`/api/teacher/journal/${entryId}`, { method: 'DELETE' });
    if (!res.ok) {
        alert('Не удалось удалить отметку');
        return;
    }
    document.getElementById('markModal')?.remove();
    await loadJournal(state.journalGroup);
}

// ---- Календарь добавления дат ----
function openAddLessonDatesModal() {
    document.getElementById('addLessonDatesModal')?.remove();

    const now = new Date();
    _calViewYear = now.getFullYear();
    _calViewMonth = now.getMonth();
    _calSelectedDates = new Set();

    const modal = document.createElement('div');
    modal.id = 'addLessonDatesModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeAddLessonDatesModal()">
            <div class="modal" style="max-width: 520px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-calendar-plus"></i>
                        </div>
                        <h2 style="margin:0;">Даты занятий</h2>
                    </div>
                    <button type="button" class="btn-icon" onclick="closeAddLessonDatesModal()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="modal-body space-y-4">
                    <div class="text-xs text-mute">
                        Нажимайте на дни в календаре, чтобы выбрать сразу несколько занятий.
                        Уже добавленные даты отмечены серым.
                    </div>

                    <div id="calRoot"></div>

                    <div class="pt-3" style="border-top:1px solid var(--line);">
                        <label class="form-label">Или вручную:</label>
                        <div class="flex gap-2">
                            <input type="date" id="manualLessonDate" class="form-input" />
                            <button type="button" class="btn btn-secondary" onclick="addManualDateToSelection()">
                                <i class="fas fa-plus"></i>
                            </button>
                        </div>
                    </div>

                    <div>
                        <div class="text-xs font-bold uppercase tracking-wider text-mute mb-2">
                            Выбрано дат: <span id="calSelectedCount">0</span>
                        </div>
                        <div id="calSelectedList" class="flex flex-wrap gap-2"></div>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" onclick="closeAddLessonDatesModal()">
                        Отмена
                    </button>
                    <button type="button" class="btn btn-primary" onclick="submitLessonDates()">
                        <i class="fas fa-check"></i> Внести даты
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    renderCalendar();
    updateSelectedDatesUI();
}

function closeAddLessonDatesModal() {
    document.getElementById('addLessonDatesModal')?.remove();
}

function renderCalendar() {
    const root = document.getElementById('calRoot');
    if (!root) return;

    const year = _calViewYear;
    const month = _calViewMonth;

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;

    const existingSet = new Set(state.journalLessons || []);
    const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    let cellsHtml = '';
    for (let i = 0; i < startWeekday; i++) {
        cellsHtml += `<div class="cal-cell empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isExisting = existingSet.has(iso);
        const isSelected = _calSelectedDates.has(iso);

        let cls = 'cal-cell';
        if (isExisting) cls += ' existing';
        else if (isSelected) cls += ' selected';

        cellsHtml += `
            <button type="button"
                    class="${cls}"
                    ${isExisting ? 'disabled title="Уже добавлена"' : `onclick="toggleCalDate('${iso}')"`}>
                <span>${d}</span>
            </button>`;
    }

    root.innerHTML = `
        <div class="cal-header">
            <button type="button" class="btn-icon" onclick="changeCalMonth(-1)">
                <i class="fas fa-chevron-left"></i>
            </button>
            <div class="font-bold text-ink">${MONTH_NAMES_RU[month]} ${year}</div>
            <button type="button" class="btn-icon" onclick="changeCalMonth(1)">
                <i class="fas fa-chevron-right"></i>
            </button>
        </div>
        <div class="cal-grid cal-weekdays">
            ${weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join('')}
        </div>
        <div class="cal-grid">
            ${cellsHtml}
        </div>
    `;
}

function changeCalMonth(delta) {
    let m = _calViewMonth + delta;
    let y = _calViewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    _calViewMonth = m;
    _calViewYear = y;
    renderCalendar();
}

function toggleCalDate(iso) {
    if (_calSelectedDates.has(iso)) _calSelectedDates.delete(iso);
    else _calSelectedDates.add(iso);
    renderCalendar();
    updateSelectedDatesUI();
}

function addManualDateToSelection() {
    const inp = document.getElementById('manualLessonDate');
    if (!inp || !inp.value) return;
    const iso = inp.value;
    const existingSet = new Set(state.journalLessons || []);
    if (existingSet.has(iso)) {
        alert('Эта дата уже добавлена');
        return;
    }
    _calSelectedDates.add(iso);
    inp.value = '';
    renderCalendar();
    updateSelectedDatesUI();
}

function updateSelectedDatesUI() {
    const countEl = document.getElementById('calSelectedCount');
    const listEl = document.getElementById('calSelectedList');
    if (countEl) countEl.textContent = String(_calSelectedDates.size);
    if (!listEl) return;

    if (!_calSelectedDates.size) {
        listEl.innerHTML = '<span class="text-xs text-mute">Ничего не выбрано</span>';
        return;
    }

    const sorted = Array.from(_calSelectedDates).sort();
    listEl.innerHTML = sorted.map(d => `
        <span class="chip" style="display:inline-flex; align-items:center; gap:6px;">
            ${formatLessonDate(d)}
            <button type="button" onclick="removeCalDate('${d}')"
                    style="background:transparent; border:none; cursor:pointer; color:var(--coral-500); font-weight:700; padding:0;">
                ×
            </button>
        </span>
    `).join('');
}

function removeCalDate(iso) {
    _calSelectedDates.delete(iso);
    renderCalendar();
    updateSelectedDatesUI();
}

async function submitLessonDates() {
    if (!_calSelectedDates.size) {
        alert('Выберите хотя бы одну дату');
        return;
    }

    const dates = Array.from(_calSelectedDates).sort();

    const res = await api('/api/teacher/journal/lessons', {
        method: 'POST',
        body: JSON.stringify({ group: state.journalGroup, dates })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось добавить даты');
        return;
    }

    closeAddLessonDatesModal();
    await loadJournal(state.journalGroup);
}

async function deleteLessonDate(group, date) {
    if (!confirm(`Удалить колонку ${formatLessonDate(date)} вместе со всеми отметками за этот день?`)) return;

    const res = await api(`/api/teacher/journal/lessons/${group}/${date}`, { method: 'DELETE' });
    if (!res.ok) {
        alert('Не удалось удалить дату');
        return;
    }
    await loadJournal(group);
}

// ---- Модалка активности студента ----
async function openStudentActivityModal(studentId) {
    document.getElementById('studentActivityModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'studentActivityModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 920px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-user"></i>
                        </div>
                        <h2 style="margin:0;" id="studentActivityTitle">Активность студента</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('studentActivityModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div id="studentActivityContent">
                        <div class="skeleton skeleton-line" style="width:60%;"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    await loadStudentActivity(studentId);
}

async function loadStudentActivity(studentId) {
    const c = document.getElementById('studentActivityContent');
    if (!c) return;

    const { ok, data } = await api(`/api/teacher/students/${studentId}/activity`);
    if (!ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить данные</div>';
        return;
    }

    const { student, journal, completions } = data;

    const titleEl = document.getElementById('studentActivityTitle');
    if (titleEl) {
        titleEl.textContent = `${student.username} · группа ${String(student.group_label || '').replace('-', '.')}`;
    }

    const journalEntriesHtml = journal.entries.length
        ? journal.entries.map(e => `
            <tr>
                <td class="text-xs text-mute">${escapeHtml(formatLessonDate(e.lesson_date || e.created_at))}</td>
                <td>
                    <span class="badge ${e.type === 'visit' ? 'badge-mint' : e.type === 'absent' ? 'badge-neutral' : 'badge-rose'}">
                        ${e.type === 'absent' ? 'н' : `${e.points > 0 ? '+' : ''}${e.points}`}
                    </span>
                </td>
                <td class="text-xs text-mute">
                    ${e.type === 'visit' ? 'Посещение' : e.type === 'absent' ? 'Пропуск' : 'Активность'}
                </td>
                <td>${escapeHtml(e.comment || '—')}</td>
                <td class="text-right" style="width:40px;">
                    <button onclick="deleteJournalEntry(${e.id}, ${studentId})"
                            class="btn-icon" title="Удалить запись"
                            style="color:var(--coral-500); width:28px; height:28px;">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="5" class="text-mute text-center">Записей нет</td></tr>';

    const completionsHtml = completions.length
        ? completions.map(c2 => {
            const statusBadge = Number(c2.checked) === 1
                ? '<span class="badge badge-mint">Верно</span>'
                : Number(c2.checked) === 2
                ? '<span class="badge badge-coral">Неверно</span>'
                : '<span class="badge badge-neutral">Не проверено</span>';

            const photosHtml = c2.photos && c2.photos.length
                ? `<div class="flex gap-2 flex-wrap">${c2.photos.map(p =>
                    `<img src="data:image/jpeg;base64,${p.photo_data}"
                          class="photo-thumb"
                          style="width:60px; height:60px;"
                          onclick="openPhotoModal(this.src)" />`).join('')}</div>`
                : '<span class="text-xs text-mute">без фото</span>';

            return `
                <tr>
                    <td class="text-xs text-mute">${escapeHtml(formatDate(c2.completed_at))}</td>
                    <td class="font-semibold text-ink">${escapeHtml(c2.title)}</td>
                    <td>
                        <span class="badge badge-rose">
                            <i class="fas fa-star"></i> ${c2.earned_xp}
                        </span>
                    </td>
                    <td>${statusBadge}</td>
                    <td>${photosHtml}</td>
                </tr>`;
        }).join('')
        : '<tr><td colspan="5" class="text-mute text-center">Пока ничего не решено</td></tr>';

    c.innerHTML = `
        <div class="grid grid-cols-3 gap-4 mb-6">
            <div class="stat-tile">
                <div class="stat-label">Посещения</div>
                <div class="stat-value">${journal.entries.filter(e => e.type === 'visit').length}</div>
            </div>
            <div class="stat-tile">
                <div class="stat-label">Итого баллов</div>
                <div class="stat-value">${journal.total_points}</div>
            </div>
            <div class="stat-tile">
                <div class="stat-label">Оценка</div>
                <div class="stat-value">${journal.grade}</div>
            </div>
        </div>

        <div class="mb-6">
            <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3"
                style="display:flex; align-items:center; gap:6px;">
                <i class="fas fa-clipboard-list"></i> Журнал баллов
            </h3>
            <div class="overflow-x-auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Баллы</th>
                            <th>Тип</th>
                            <th>Комментарий</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>${journalEntriesHtml}</tbody>
                </table>
            </div>
        </div>

        <div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3"
                style="display:flex; align-items:center; gap:6px;">
                <i class="fas fa-tasks"></i> Решённые активности в системе
            </h3>
            <div class="overflow-x-auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Активность</th>
                            <th>XP</th>
                            <th>Статус</th>
                            <th>Фото</th>
                        </tr>
                    </thead>
                    <tbody>${completionsHtml}</tbody>
                </table>
            </div>
        </div>
    `;
}

async function deleteJournalEntry(id, studentId) {
    if (!confirm('Удалить эту запись?')) return;
    await api(`/api/teacher/journal/${id}`, { method: 'DELETE' });
    await loadJournal(state.journalGroup);
    if (document.getElementById('studentActivityModal')) {
        await loadStudentActivity(studentId);
    }
}

async function cleanupGroup(group) {
    if (!confirm(`Удалить группу ${group}? Все практические задания этой группы будут скрыты (лекции останутся).`)) return;
    if (!confirm('Точно?')) return;

    await api('/api/teacher/students/cleanup', {
        method: 'POST',
        body: JSON.stringify({ group, confirm: 'DELETE' })
    });

    await loadJournal(group);
}

// ============ ПРЕПОДАВАТЕЛЬ: МАТЕРИАЛЫ ============
function renderTeacherMaterials() {
    const groups = ['3-1', '3-2', '4-1'];
    const activeGroup = state.teacherGroupFilter || '3-1';

    const tabsHtml = groups.map(g => `
        <button onclick="setTeacherGroup('${g}')"
                data-group="${g}"
                class="tab-btn teacher-group-tab ${activeGroup === g ? 'active' : ''}">
            <i class="fas fa-users"></i> Группа ${g.replace('-', '.')}
        </button>
    `).join('');

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-book"></i></div>
                <div class="page-header-text grow">
                    <h1>Учебные материалы</h1>
                    <p>Лекции и активности по группам</p>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <button onclick="openAddLectureModal()" class="btn btn-secondary">
                        <i class="fas fa-book"></i> Добавить лекцию
                    </button>
                    <button onclick="openAddActivityModal()" class="btn btn-primary">
                        <i class="fas fa-plus"></i> Добавить активность
                    </button>
                </div>
            </div>

            <div class="flex gap-2 mb-6 flex-wrap">${tabsHtml}</div>

            <div id="teacherMaterialsContent" class="space-y-6">
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    <div class="panel"><div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                        <div class="skeleton skeleton-line mt-4" style="width:80%;"></div>
                    </div></div>
                    <div class="panel"><div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                        <div class="skeleton skeleton-line mt-4" style="width:80%;"></div>
                    </div></div>
                </div>
            </div>
        </div>
    `;
}

function setTeacherGroup(group) {
    state.teacherGroupFilter = group;
    document.querySelectorAll('.teacher-group-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    renderTeacherMaterialsContent();
}

// ---- Добавить лекцию ----
function openAddLectureModal() {
    document.getElementById('addLectureModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'addLectureModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeAddLectureModal()">
            <div class="modal" style="max-width: 560px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-book"></i>
                        </div>
                        <h2 style="margin:0;">Добавить лекцию</h2>
                    </div>
                    <button type="button" class="btn-icon" onclick="closeAddLectureModal()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <form id="addLectureForm" class="flex flex-col overflow-hidden">
                    <div class="modal-body space-y-4">
                        <div class="form-group mb-0">
                            <label class="form-label">Группы</label>
                            <div id="lecGroups" class="checkbox-group">
                                <label><input type="checkbox" value="3-1" class="form-checkbox lec-group-cb" /> 3.1</label>
                                <label><input type="checkbox" value="3-2" class="form-checkbox lec-group-cb" /> 3.2</label>
                                <label><input type="checkbox" value="4-1" class="form-checkbox lec-group-cb" /> 4.1</label>
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Название темы</label>
                            <input type="text" id="lecTitle" class="form-input"
                                   placeholder="Например: История криптологии" required />
                        </div>

                        <div class="form-group mb-0">
                            <div class="flex justify-between items-center" style="margin-bottom: 8px;">
                                <label class="form-label" style="margin:0;">PDF из папки lectures</label>
                                <button type="button"
                                        onclick="loadLectureFilesForSelect('lecFileName', '')"
                                        class="btn btn-ghost btn-sm"
                                        title="Обновить список">
                                    <i class="fas fa-sync-alt"></i>
                                </button>
                            </div>
                            <select id="lecFileName" class="form-select">
                                <option value="">-- Без файла (только текст) --</option>
                            </select>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Текст лекции</label>
                            <textarea id="lecContent" class="form-textarea" rows="4"
                                      placeholder="Описание или текст лекции"></textarea>
                        </div>
                    </div>

                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary"
                                onclick="closeAddLectureModal()">
                            Отмена
                        </button>
                        <button type="submit" class="btn btn-primary">
                            <i class="fas fa-plus"></i> Создать лекцию
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    loadLectureFilesForSelect('lecFileName', '');
    setTimeout(() => document.getElementById('lecTitle')?.focus(), 50);
}

function closeAddLectureModal() {
    document.getElementById('addLectureModal')?.remove();
}

// ---- Добавить активность ----
function openAddActivityModal() {
    document.getElementById('addActivityModal')?.remove();

    _tempQuestions = [];
    _selectedFileData = null;
    _selectedFileName = null;
    _selectedFileType = null;

    const modal = document.createElement('div');
    modal.id = 'addActivityModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeAddActivityModal()">
            <div class="modal" style="max-width: 640px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-tasks"></i>
                        </div>
                        <h2 style="margin:0;">Добавить активность</h2>
                    </div>
                    <button type="button" class="btn-icon" onclick="closeAddActivityModal()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <form id="addActivityForm" class="flex flex-col overflow-hidden">
                    <div class="modal-body space-y-4">
                        <div class="form-group mb-0">
                            <label class="form-label">Группы</label>
                            <div id="actGroups" class="checkbox-group">
                                <label><input type="checkbox" value="3-1" class="form-checkbox act-group-cb" /> 3.1</label>
                                <label><input type="checkbox" value="3-2" class="form-checkbox act-group-cb" /> 3.2</label>
                                <label><input type="checkbox" value="4-1" class="form-checkbox act-group-cb" /> 4.1</label>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Тип активности</label>
                                <select id="actType" class="form-select" required onchange="handleActTypeChange()">
                                    <option value="custom">Задача</option>
                                    <option value="cipher">Шифр</option>
                                    <option value="quiz">Квиз</option>
                                    <option value="test">Тест</option>
                                    <option value="game">Своя игра</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Опыт (XP)</label>
                                <input type="number" id="actXp" class="form-input"
                                       value="10" min="1" max="100" required />
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Название</label>
                            <input type="text" id="actTitle" class="form-input"
                                   placeholder="Название активности" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Описание / условие</label>
                            <textarea id="actDesc" class="form-textarea" rows="3"
                                      placeholder="Условие задачи или описание" required></textarea>
                        </div>

                        <div id="customAnswerContainer" class="form-group mb-0">
                            <label class="form-label">Правильный ответ (для задачи)</label>
                            <input type="text" id="actCorrectAnswer" class="form-input"
                                   placeholder="Ответ, который должен ввести студент" />
                        </div>

                        <div class="form-group mb-0">
                            <div class="flex justify-between items-center" style="margin-bottom: 8px;">
                                <label class="form-label" style="margin:0;">Файл из папки tasks</label>
                                <button type="button"
                                        onclick="loadTaskFilesForSelect('actServerFileName', '')"
                                        class="btn btn-ghost btn-sm">
                                    <i class="fas fa-sync-alt"></i>
                                </button>
                            </div>
                            <select id="actServerFileName" class="form-select">
                                <option value="">-- Не использовать --</option>
                            </select>
                        </div>

                        <div class="text-center text-xs text-mute">— или —</div>

                        <div class="rounded-2xl p-4 text-center cursor-pointer relative"
                             style="border:2px dashed var(--line-strong); background: var(--cream-50);">
                            <input type="file" id="actFile"
                                   class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                   onchange="handleFileSelect(this)" />
                            <i class="fas fa-cloud-upload-alt text-2xl text-mute mb-1"></i>
                            <div class="text-xs text-mute" id="fileNameDisplay">
                                Нажмите, чтобы прикрепить файл с компьютера
                            </div>
                        </div>

                        <div id="quizTimeLimitContainer" class="hidden form-group mb-0">
                            <label class="form-label">Время на квиз (секунд)</label>
                            <input type="number" id="actTimeLimit" class="form-input"
                                   value="300" min="30" max="3600" />
                        </div>

                        <div id="actQuestionsContainer"
                             class="hidden space-y-4 border-t pt-4"
                             style="border-color:var(--line);">
                            <div class="flex justify-between items-center">
                                <label class="form-label" style="margin:0;">Вопросы</label>
                                <button type="button" onclick="addActQuestion()"
                                        class="btn btn-secondary btn-sm">
                                    <i class="fas fa-plus"></i> Добавить вопрос
                                </button>
                            </div>
                            <div id="actQuestionsList" class="space-y-3"></div>
                        </div>
                    </div>

                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary"
                                onclick="closeAddActivityModal()">
                            Отмена
                        </button>
                        <button type="submit" class="btn btn-primary">
                            <i class="fas fa-plus"></i> Создать активность
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    loadTaskFilesForSelect('actServerFileName', '');
    handleActTypeChange();
    renderQuestionsList();
    setTimeout(() => document.getElementById('actTitle')?.focus(), 50);
}

function closeAddActivityModal() {
    document.getElementById('addActivityModal')?.remove();
    _tempQuestions = [];
    _selectedFileData = null;
    _selectedFileName = null;
    _selectedFileType = null;
}

function handleActTypeChange() {
    const type = document.getElementById('actType')?.value;
    const isQuiz = type === 'test' || type === 'quiz';

    const cbs = document.querySelectorAll('.act-group-cb');
    cbs.forEach(cb => {
        if (type === 'cipher' && cb.value !== '3-1') {
            cb.checked = false;
            cb.disabled = true;
        } else {
            cb.disabled = false;
        }
    });

    if (type === 'cipher') {
        const cb31 = document.querySelector('.act-group-cb[value="3-1"]');
        if (cb31) cb31.checked = true;
    }

    const qContainer = document.getElementById('actQuestionsContainer');
    const tlContainer = document.getElementById('quizTimeLimitContainer');
    const ansContainer = document.getElementById('customAnswerContainer');

    if (qContainer) qContainer.classList.toggle('hidden', !isQuiz);
    if (tlContainer) tlContainer.classList.toggle('hidden', type !== 'quiz');
    if (ansContainer) ansContainer.classList.toggle('hidden', type !== 'custom');

    document.querySelectorAll('#actQuestionsList input, #actQuestionsList textarea')
        .forEach(el => { el.disabled = !isQuiz; });
}

function addActQuestion() {
    _tempQuestions.push({
        text: '',
        question_type: 'choice',
        options: ['', '', ''],
        correct: 0,
        correct_text: ''
    });
    renderQuestionsList();
}

function removeActQuestion(index) {
    _tempQuestions.splice(index, 1);
    renderQuestionsList();
}

function updateActQuestion(index, field, value) {
    if (!_tempQuestions[index]) return;
    if (field === 'text') _tempQuestions[index].text = value;
    if (field === 'opt0') _tempQuestions[index].options[0] = value;
    if (field === 'opt1') _tempQuestions[index].options[1] = value;
    if (field === 'opt2') _tempQuestions[index].options[2] = value;
    if (field === 'correct') _tempQuestions[index].correct = Number(value);
    if (field === 'question_type') _tempQuestions[index].question_type = value;
    if (field === 'correct_text') _tempQuestions[index].correct_text = value;
}

function renderQuestionsList() {
    const list = document.getElementById('actQuestionsList');
    if (!list) return;

    if (!_tempQuestions.length) {
        list.innerHTML = `
            <div class="p-5 text-center text-sm text-mute rounded-xl"
                 style="border:1px dashed var(--line-strong);">
                <i class="fas fa-info-circle mr-1"></i>
                Нажмите «Добавить вопрос», чтобы создать первый
            </div>
        `;
        return;
    }

    list.innerHTML = _tempQuestions.map((q, i) => {
        const isText = (q.question_type || 'choice') === 'text';

        const typeSwitcher = `
            <div class="flex items-center gap-4 mb-3">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="qtype_${i}" value="choice" class="form-radio"
                           ${!isText ? 'checked' : ''}
                           onchange="updateActQuestion(${i}, 'question_type', 'choice'); renderQuestionsList()" />
                    С вариантами
                </label>
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="qtype_${i}" value="text" class="form-radio"
                           ${isText ? 'checked' : ''}
                           onchange="updateActQuestion(${i}, 'question_type', 'text'); renderQuestionsList()" />
                    Открытый ответ
                </label>
            </div>`;

        const body = isText
            ? `
                <div class="form-group mb-0">
                    <label class="form-label">Правильный ответ (текст)</label>
                    <input type="text"
                           value="${escapeHtml(q.correct_text || '')}"
                           oninput="updateActQuestion(${i}, 'correct_text', this.value)"
                           class="form-input"
                           placeholder="Например: 42" required />
                </div>`
            : `
                <div class="space-y-2">
                    ${[0, 1, 2].map(idx => `
                        <div class="flex items-center gap-2">
                            <input type="radio" name="correct_${i}" value="${idx}" class="form-radio"
                                   ${q.correct === idx ? 'checked' : ''}
                                   onchange="updateActQuestion(${i}, 'correct', ${idx})" />
                            <input type="text"
                                   value="${escapeHtml(q.options[idx] || '')}"
                                   oninput="updateActQuestion(${i}, 'opt${idx}', this.value)"
                                   class="form-input"
                                   placeholder="Вариант ${idx + 1}" required />
                        </div>
                    `).join('')}
                </div>`;

        return `
            <div class="p-4 rounded-xl relative"
                 style="background:var(--cream-50); border:1px solid var(--line);">
                <button type="button"
                        onclick="removeActQuestion(${i})"
                        class="btn-icon absolute top-2 right-2"
                        title="Удалить вопрос">
                    <i class="fas fa-times"></i>
                </button>

                <div class="form-group">
                    <label class="form-label">Вопрос #${i + 1}</label>
                    <input type="text"
                           value="${escapeHtml(q.text)}"
                           oninput="updateActQuestion(${i}, 'text', this.value)"
                           class="form-input"
                           placeholder="Текст вопроса" required />
                </div>

                ${typeSwitcher}
                ${body}
            </div>
        `;
    }).join('');
}

function updateTeacherSemesterOptions(prefix) {
    const course = document.getElementById(prefix + 'Course')?.value;
    const sem = document.getElementById(prefix + 'Semester');
    if (!sem) return;

    if (course === '3') {
        sem.innerHTML = '<option value="1">1 сем</option><option value="2">2 сем</option>';
    } else if (course === '4') {
        sem.innerHTML = '<option value="1">1 сем</option>';
    } else {
        sem.innerHTML = '<option value="">-</option>';
    }
}

async function loadTeacherMaterials() {
    try {
        const [lecRes, actRes] = await Promise.all([
            api('/api/lectures'),
            api('/api/activities')
        ]);

        if (lecRes.ok) _allLectures = lecRes.data;
        if (actRes.ok) {
            _allActivities = actRes.data.filter(a => Number(a.is_deleted) !== 1);
        }

        if (!lecRes.ok || !actRes.ok) {
            console.error('Не удалось загрузить материалы', {
                lectures: lecRes.status,
                activities: actRes.status
            });
        }

        renderTeacherMaterialsContent();
    } catch (e) {
        console.error('loadTeacherMaterials error:', e);
        const c = document.getElementById('teacherMaterialsContent');
        if (c) {
            c.innerHTML = `
                <div class="panel p-8 text-center" style="color:var(--coral-500); grid-column: 1 / -1;">
                    <i class="fas fa-exclamation-triangle text-4xl mb-3"></i>
                    <div class="font-bold text-lg mb-2">Ошибка загрузки материалов</div>
                    <div class="text-sm text-mute mb-4">${escapeHtml(e.message || 'Неизвестная ошибка')}</div>
                    <button onclick="loadTeacherMaterials()" class="btn btn-primary btn-sm">
                        <i class="fas fa-sync-alt"></i> Повторить
                    </button>
                </div>
            `;
        }
    }
}

function renderTeacherMaterialsContent() {
    const c = document.getElementById('teacherMaterialsContent');
    if (!c) return;

    const group = state.teacherGroupFilter || '3-1';
    const [course, semester] = group.split('-').map(Number);

    const lecs = _allLectures.filter(
        l => Number(l.course) === course && Number(l.semester) === semester
    );

    const acts = _allActivities.filter(
        a => Number(a.course) === course &&
             Number(a.semester) === semester &&
             Number(a.is_deleted) !== 1
    );

    const lecsHtml = lecs.length
        ? lecs.map(l => renderTeacherLectureItem(l)).join('')
        : '<p class="text-sm text-mute" style="margin:0;">В этой группе пока нет лекций</p>';

    const actsHtml = acts.length
        ? acts.map(a => renderTeacherActivityItem(a)).join('')
        : '<p class="text-sm text-mute" style="margin:0;">В этой группе пока нет активностей</p>';

    c.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div class="panel">
                <div class="panel-header">
                    <h2 class="flex items-center gap-3" style="margin:0; font-size: 1.15rem;">
                        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-book"></i>
                        </div>
                        Лекции
                    </h2>
                    <span class="chip">
                        <i class="fas fa-book" style="color: var(--lav-500);"></i>
                        ${lecs.length}
                    </span>
                </div>
                <div class="panel-body">
                    <div class="space-y-2">${lecsHtml}</div>
                </div>
            </div>

            <div class="panel">
                <div class="panel-header">
                    <h2 class="flex items-center gap-3" style="margin:0; font-size: 1.15rem;">
                        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-tasks"></i>
                        </div>
                        Активности
                    </h2>
                    <span class="chip">
                        <i class="fas fa-tasks" style="color: var(--rose-500);"></i>
                        ${acts.length}
                    </span>
                </div>
                <div class="panel-body">
                    <div class="space-y-2">${actsHtml}</div>
                </div>
            </div>
        </div>
    `;
}

function renderTeacherLectureItem(l) {
    const isVisible = Number(l.is_visible) === 1;
    const fIcon = l.file_name
        ? getFileIcon(l.file_name)
        : { icon: 'fa-file-alt', color: 'text-mute' };

    return `
        <div class="list-row" style="opacity:${!isVisible ? 0.65 : 1};">
            <div class="icon-chip" style="background:var(--lav-50); color:var(--lav-500);">
                <i class="fas ${fIcon.icon}"></i>
            </div>

            <div class="grow">
                <div class="font-semibold text-sm text-ink truncate">
                    ${escapeHtml(l.title)}
                </div>
                <div class="text-xs text-mute flex items-center gap-2 mt-1">
                    <span class="chip" style="padding: 2px 8px; font-size: 10px;">
                        ${Number(l.course)}.${Number(l.semester)}
                    </span>
                    ${!isVisible ? '<span class="badge badge-neutral">Скрыто</span>' : ''}
                </div>
            </div>

            <button onclick="openLecture(${l.id})"
                    class="btn-icon" title="Открыть">
                <i class="fas fa-up-right-from-square"></i>
            </button>

            <button onclick="toggleLectureVisibility(${l.id}, ${isVisible ? 0 : 1})"
                    class="btn-icon" title="${isVisible ? 'Скрыть' : 'Показать'}">
                <i class="fas fa-${isVisible ? 'eye' : 'eye-slash'}"></i>
            </button>

            <button onclick="openEditLectureModal(${l.id})"
                    class="btn-icon" title="Редактировать">
                <i class="fas fa-edit"></i>
            </button>

            <button onclick="deleteLecture(${l.id})"
                    class="btn-icon" title="Удалить"
                    style="color:var(--coral-500);">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
}

function renderTeacherActivityItem(a) {
    const isVisible = Number(a.is_visible) === 1;
    const cfg = TYPE_CONFIG[a.type] || TYPE_CONFIG.custom;

    return `
        <div class="list-row" style="opacity:${!isVisible ? 0.65 : 1};">
            <div class="icon-chip" style="background:var(--rose-50); color:var(--rose-500);">
                <i class="fas ${cfg.icon}"></i>
            </div>

            <div class="grow">
                <div class="font-semibold text-sm text-ink truncate">
                    ${escapeHtml(a.title)}
                </div>
                <div class="text-xs text-mute flex items-center gap-2 flex-wrap mt-1">
                    <span class="chip" style="padding: 2px 8px; font-size: 10px;">
                        ${cfg.label}
                    </span>
                    <span class="badge badge-rose">
                        <i class="fas fa-star"></i> ${a.xp || 10} XP
                    </span>
                    ${!isVisible ? '<span class="badge badge-neutral">Скрыто</span>' : ''}
                </div>
            </div>

            <button onclick="openTeacherActivityPreview(${a.id})"
                    class="btn-icon" title="Открыть">
                <i class="fas fa-up-right-from-square"></i>
            </button>

            <button onclick="toggleActivityVisibility(${a.id}, ${isVisible ? 0 : 1})"
                    class="btn-icon" title="${isVisible ? 'Скрыть' : 'Показать'}">
                <i class="fas fa-${isVisible ? 'eye' : 'eye-slash'}"></i>
            </button>

            <button onclick="openEditActivityModal(${a.id})"
                    class="btn-icon" title="Редактировать">
                <i class="fas fa-edit"></i>
            </button>

            <button onclick="deleteActivity(${a.id})"
                    class="btn-icon" title="Удалить"
                    style="color:var(--coral-500);">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
}

// ---- Просмотр активности преподавателем ----
async function openTeacherActivityPreview(id) {
    document.getElementById('teacherActivityPreview')?.remove();

    const modal = document.createElement('div');
    modal.id = 'teacherActivityPreview';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 820px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-eye"></i>
                        </div>
                        <h2 style="margin:0;">Просмотр активности</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('teacherActivityPreview').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body" id="teacherActivityPreviewBody">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    const { ok, data } = await api(`/api/teacher/activities/${id}`);
    const body = document.getElementById('teacherActivityPreviewBody');
    if (!body) return;

    if (!ok) {
        body.innerHTML = '<div class="text-mute">Не удалось загрузить активность</div>';
        return;
    }

    const cfg = TYPE_CONFIG[data.type] || TYPE_CONFIG.custom;
    const isQuiz = data.type === 'test' || data.type === 'quiz';

    let fileHtml = '';
    if (data.file_data && data.file_name) {
        fileHtml = `
            <div class="mt-4 flex items-center gap-3 flex-wrap">
                <a href="data:application/octet-stream;base64,${data.file_data}"
                   download="${escapeHtml(data.file_name)}"
                   class="btn btn-secondary btn-sm">
                    <i class="fas fa-download"></i> ${escapeHtml(data.file_name)}
                </a>
            </div>`;
    } else if (data.file_name) {
        fileHtml = `
            <div class="mt-4 flex items-center gap-3 flex-wrap">
                <a href="/tasks/${encodeURIComponent(data.file_name)}"
                   target="_blank"
                   class="btn btn-secondary btn-sm">
                    <i class="fas fa-download"></i> ${escapeHtml(data.file_name)}
                </a>
            </div>`;
    }

    let customAnswerHtml = '';
    if (data.type === 'custom' && data.correct_answer) {
        customAnswerHtml = `
            <div class="mt-4 p-3 rounded-xl"
                 style="background: var(--mint-50); border: 1px solid var(--mint-200);">
                <span class="text-xs font-bold uppercase tracking-wider"
                      style="color: var(--mint-500);">Правильный ответ:</span>
                <span class="font-bold text-ink ml-2">${escapeHtml(data.correct_answer)}</span>
            </div>`;
    }

    let questionsHtml = '';
    if (isQuiz && data.questions && data.questions.length) {
        questionsHtml = `
            <div class="mt-6">
                <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3">
                    Вопросы (${data.questions.length})
                </h3>
                <div class="space-y-3">
                    ${data.questions.map((q, i) => {
                        const isText = (q.question_type || 'choice') === 'text';
                        let answerHtml = '';
                        if (isText) {
                            answerHtml = `
                                <div class="text-sm mt-2">
                                    <span class="font-bold" style="color: var(--mint-500);">Ответ:</span>
                                    ${escapeHtml(q.correct_text || '—')}
                                </div>`;
                        } else {
                            answerHtml = `
                                <div class="space-y-1 mt-2">
                                    ${(q.options || []).map((opt, oi) => {
                                        const correct = Number(q.correct_option) === oi;
                                        return `
                                            <div class="text-sm p-2 rounded"
                                                 style="${correct
                                                     ? 'background: var(--mint-50); color: var(--mint-500); font-weight:700;'
                                                     : 'color: var(--ink);'}">
                                                ${correct ? '✓ ' : '&nbsp;&nbsp; '}${escapeHtml(opt)}
                                            </div>`;
                                    }).join('')}
                                </div>`;
                        }
                        return `
                            <div class="p-4 rounded-xl"
                                 style="background: var(--cream-50); border: 1px solid var(--line);">
                                <div class="font-bold text-ink">
                                    #${i + 1}. ${escapeHtml(q.question_text)}
                                </div>
                                ${answerHtml}
                            </div>`;
                    }).join('')}
                </div>
            </div>`;
    }

    body.innerHTML = `
        <div class="inline-flex items-center gap-2 mb-3 flex-wrap">
            <span class="badge ${cfg.badge}">
                <i class="fas ${cfg.icon}"></i> ${cfg.label}
            </span>
            <span class="badge badge-rose">
                <i class="fas fa-star"></i> ${data.xp || 10} XP
            </span>
            ${data.time_limit ? `<span class="badge badge-neutral">${data.time_limit} сек</span>` : ''}
            ${Number(data.is_visible) === 1
                ? '<span class="badge badge-mint">Видима</span>'
                : '<span class="badge badge-neutral">Скрыта</span>'}
        </div>
        <h2 style="margin: 0 0 12px 0; font-size: 1.5rem;">${escapeHtml(data.title)}</h2>
        <div class="text-ink whitespace-pre-wrap leading-relaxed" style="font-size: 1rem;">
            ${escapeHtml(data.description || 'Без описания')}
        </div>
        ${fileHtml}
        ${customAnswerHtml}
        ${questionsHtml}
    `;
}

async function toggleLectureVisibility(id, newVal) {
    const { ok } = await api(`/api/teacher/lectures/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ is_visible: newVal })
    });
    if (ok) loadTeacherMaterials();
    else alert('Не удалось изменить видимость');
}

async function toggleActivityVisibility(id, newVal) {
    const { ok } = await api(`/api/teacher/activities/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ is_visible: newVal })
    });
    if (ok) loadTeacherMaterials();
    else alert('Не удалось изменить видимость');
}

async function deleteLecture(id) {
    if (!confirm('Удалить лекцию навсегда?')) return;

    const res = await api(`/api/teacher/lectures/${id}`, { method: 'DELETE' });

    if (!res.ok) {
        console.error('deleteLecture failed:', res);
        alert(res.data?.message || 'Не удалось удалить лекцию');
        return;
    }

    _allLectures = _allLectures.filter(l => Number(l.id) !== Number(id));
    renderTeacherMaterialsContent();
    loadTeacherMaterials();
}

async function deleteActivity(id) {
    if (!confirm('Удалить активность навсегда? Студенты её больше не увидят, опыт сохранится.')) return;

    _allActivities = _allActivities.filter(a => Number(a.id) !== Number(id));
    renderTeacherMaterialsContent();

    const res = await api(`/api/teacher/activities/${id}`, { method: 'DELETE' });

    if (!res.ok) {
        console.error('deleteActivity failed:', res);
        alert(res.data?.message || 'Не удалось удалить активность');
        loadTeacherMaterials();
        return;
    }

    loadTeacherMaterials();
}

// ============ МОДАЛКИ РЕДАКТИРОВАНИЯ ============
function openEditLectureModal(id) {
    const lec = _allLectures.find(l => Number(l.id) === Number(id));
    if (!lec) return;

    document.getElementById('editLectureModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'editLectureModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 560px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-edit"></i>
                        </div>
                        <h2 style="margin:0;">Редактировать лекцию</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('editLectureModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <form id="editLectureForm" class="flex flex-col overflow-hidden">
                    <div class="modal-body space-y-4">
                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Курс</label>
                                <select id="editLecCourse" class="form-select"
                                        required onchange="updateTeacherSemesterOptions('editLec')">
                                    <option value="3">3 курс</option>
                                    <option value="4">4 курс</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Семестр</label>
                                <select id="editLecSemester" class="form-select" required>
                                    <option value="1">1 сем</option>
                                    <option value="2">2 сем</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Название</label>
                            <input type="text" id="editLecTitle" class="form-input" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">PDF из папки lectures</label>
                            <select id="editLecFileName" class="form-select">
                                <option value="">-- Без файла --</option>
                            </select>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Текст лекции</label>
                            <textarea id="editLecContent" class="form-textarea" rows="4"></textarea>
                        </div>
                    </div>

                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary"
                                onclick="document.getElementById('editLectureModal').remove()">
                            Отмена
                        </button>
                        <button type="submit" class="btn btn-primary">
                            <i class="fas fa-save"></i> Сохранить
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('editLecCourse').value = String(lec.course);
    updateTeacherSemesterOptions('editLec');
    document.getElementById('editLecSemester').value = String(lec.semester);
    document.getElementById('editLecTitle').value = lec.title;
    document.getElementById('editLecContent').value = lec.content || '';

    loadLectureFilesForSelect('editLecFileName', lec.file_name || '');
    document.getElementById('editLectureForm').dataset.editId = String(id);
}

function openEditActivityModal(id) {
    const act = _allActivities.find(a => Number(a.id) === Number(id));
    if (!act) return;

    document.getElementById('editActivityModal')?.remove();

    _editTempQuestions = act.questions
        ? act.questions.map(q => ({
              text: q.question_text || q.text,
              question_type: q.question_type || 'choice',
              options: q.options || [],
              correct: q.correct_option !== undefined ? q.correct_option : q.correct,
              correct_text: q.correct_text || ''
          }))
        : [];

    const modal = document.createElement('div');
    modal.id = 'editActivityModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 640px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-edit"></i>
                        </div>
                        <h2 style="margin:0;">Редактировать активность</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('editActivityModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <form id="editActivityForm" class="flex flex-col overflow-hidden">
                    <div class="modal-body space-y-4">
                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Курс</label>
                                <select id="editActCourse" class="form-select"
                                        required onchange="updateTeacherSemesterOptions('editAct')">
                                    <option value="3">3 курс</option>
                                    <option value="4">4 курс</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Семестр</label>
                                <select id="editActSemester" class="form-select" required>
                                    <option value="1">1 сем</option>
                                    <option value="2">2 сем</option>
                                </select>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Тип активности</label>
                                <select id="editActType" class="form-select"
                                        required onchange="handleEditActTypeChange()">
                                    <option value="custom">Задача</option>
                                    <option value="cipher">Шифр</option>
                                    <option value="quiz">Квиз</option>
                                    <option value="test">Тест</option>
                                    <option value="game">Своя игра</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Опыт (XP)</label>
                                <input type="number" id="editActXp" class="form-input"
                                       value="${act.xp || 10}"
                                       min="1" max="100" required />
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Название</label>
                            <input type="text" id="editActTitle" class="form-input" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Описание / условие</label>
                            <textarea id="editActDesc" class="form-textarea" rows="3"></textarea>
                        </div>

                        <div id="editCustomAnswerContainer" class="form-group mb-0">
                            <label class="form-label">Правильный ответ (для задачи)</label>
                            <input type="text" id="editActCorrectAnswer" class="form-input"
                                   value="${escapeHtml(act.correct_answer || '')}" />
                        </div>

                        ${act.file_name ? `
                        <div class="p-3 rounded-xl text-sm flex items-center gap-2"
                             style="background: var(--cream-50); border: 1px solid var(--line);">
                            <i class="fas fa-file text-mute"></i>
                            <span class="text-mute">Текущий файл:</span>
                            <span class="font-semibold text-ink">${escapeHtml(act.file_name)}</span>
                        </div>` : ''}

                        <div class="form-group mb-0">
                            <div class="flex justify-between items-center" style="margin-bottom: 8px;">
                                <label class="form-label" style="margin:0;">Новый файл из папки tasks</label>
                                <button type="button"
                                        onclick="loadTaskFilesForSelect('editActServerFileName', '')"
                                        class="btn btn-ghost btn-sm">
                                    <i class="fas fa-sync-alt"></i>
                                </button>
                            </div>
                            <select id="editActServerFileName" class="form-select">
                                <option value="">-- Не менять --</option>
                            </select>
                        </div>

                        <div class="rounded-2xl p-4 text-center cursor-pointer relative"
                             style="border:2px dashed var(--line-strong); background: var(--cream-50);">
                            <input type="file" id="editActFile"
                                   class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                   onchange="handleEditActFileSelect(this)" />
                            <i class="fas fa-cloud-upload-alt text-2xl text-mute mb-1"></i>
                            <div class="text-xs text-mute" id="editActFileNameDisplay">
                                ${act.file_name ? 'Заменить файл с компьютера' : 'Прикрепить файл'}
                            </div>
                        </div>

                        <div id="editQuizTimeLimitContainer" class="hidden form-group mb-0">
                            <label class="form-label">Время на квиз (секунд)</label>
                            <input type="number" id="editActTimeLimit" class="form-input"
                                   value="${act.time_limit || 300}"
                                   min="30" max="3600" />
                        </div>

                        <div id="editActQuestionsContainer"
                             class="hidden space-y-4 border-t pt-4"
                             style="border-color:var(--line);">
                            <div class="flex justify-between items-center">
                                <label class="form-label" style="margin:0;">Вопросы</label>
                                <button type="button"
                                        onclick="addEditActQuestion()"
                                        class="btn btn-secondary btn-sm">
                                    <i class="fas fa-plus"></i> Добавить
                                </button>
                            </div>
                            <div id="editActQuestionsList" class="space-y-3"></div>
                        </div>
                    </div>

                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary"
                                onclick="document.getElementById('editActivityModal').remove()">
                            Отмена
                        </button>
                        <button type="submit" class="btn btn-primary">
                            <i class="fas fa-save"></i> Сохранить
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('editActCourse').value = String(act.course);
    updateTeacherSemesterOptions('editAct');
    document.getElementById('editActSemester').value = String(act.semester);
    document.getElementById('editActType').value = act.type;
    document.getElementById('editActTitle').value = act.title;
    document.getElementById('editActDesc').value = act.description || '';

    _editActFileData = null;
    _editActFileName = null;
    _editActFileType = null;

    handleEditActTypeChange();
    renderEditQuestionsList();
    loadTaskFilesForSelect('editActServerFileName', '');

    document.getElementById('editActivityForm').dataset.editId = String(id);
}

// ---- Редактирование: тип активности ----
function handleEditActTypeChange() {
    const type = document.getElementById('editActType')?.value;
    const isQuiz = type === 'test' || type === 'quiz';

    const qContainer = document.getElementById('editActQuestionsContainer');
    const tlContainer = document.getElementById('editQuizTimeLimitContainer');
    const ansContainer = document.getElementById('editCustomAnswerContainer');

    if (qContainer) qContainer.classList.toggle('hidden', !isQuiz);
    if (tlContainer) tlContainer.classList.toggle('hidden', type !== 'quiz');
    if (ansContainer) ansContainer.classList.toggle('hidden', type !== 'custom');

    document.querySelectorAll('#editActQuestionsList input, #editActQuestionsList textarea')
        .forEach(el => { el.disabled = !isQuiz; });
}

function addEditActQuestion() {
    _editTempQuestions.push({
        text: '',
        question_type: 'choice',
        options: ['', '', ''],
        correct: 0,
        correct_text: ''
    });
    renderEditQuestionsList();
}

function removeEditActQuestion(index) {
    _editTempQuestions.splice(index, 1);
    renderEditQuestionsList();
}

function updateEditActQuestion(index, field, value) {
    if (!_editTempQuestions[index]) return;
    if (field === 'text') _editTempQuestions[index].text = value;
    if (field === 'opt0') _editTempQuestions[index].options[0] = value;
    if (field === 'opt1') _editTempQuestions[index].options[1] = value;
    if (field === 'opt2') _editTempQuestions[index].options[2] = value;
    if (field === 'correct') _editTempQuestions[index].correct = Number(value);
    if (field === 'question_type') _editTempQuestions[index].question_type = value;
    if (field === 'correct_text') _editTempQuestions[index].correct_text = value;
}

function renderEditQuestionsList() {
    const list = document.getElementById('editActQuestionsList');
    if (!list) return;

    if (!_editTempQuestions.length) {
        list.innerHTML = `
            <div class="p-5 text-center text-sm text-mute rounded-xl"
                 style="border:1px dashed var(--line-strong);">
                <i class="fas fa-info-circle mr-1"></i>
                Нажмите «Добавить», чтобы создать вопрос
            </div>
        `;
        return;
    }

    list.innerHTML = _editTempQuestions.map((q, i) => {
        const isText = (q.question_type || 'choice') === 'text';

        const typeSwitcher = `
            <div class="flex items-center gap-4 mb-3">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="eqtype_${i}" value="choice" class="form-radio"
                           ${!isText ? 'checked' : ''}
                           onchange="updateEditActQuestion(${i}, 'question_type', 'choice'); renderEditQuestionsList()" />
                    С вариантами
                </label>
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="eqtype_${i}" value="text" class="form-radio"
                           ${isText ? 'checked' : ''}
                           onchange="updateEditActQuestion(${i}, 'question_type', 'text'); renderEditQuestionsList()" />
                    Открытый ответ
                </label>
            </div>`;

        const body = isText
            ? `
                <div class="form-group mb-0">
                    <label class="form-label">Правильный ответ (текст)</label>
                    <input type="text"
                           value="${escapeHtml(q.correct_text || '')}"
                           oninput="updateEditActQuestion(${i}, 'correct_text', this.value)"
                           class="form-input"
                           placeholder="Например: 42" />
                </div>`
            : `
                <div class="space-y-2">
                    ${[0, 1, 2].map(idx => `
                        <div class="flex items-center gap-2">
                            <input type="radio" name="ecorrect_${i}" value="${idx}" class="form-radio"
                                   ${q.correct === idx ? 'checked' : ''}
                                   onchange="updateEditActQuestion(${i}, 'correct', ${idx})" />
                            <input type="text"
                                   value="${escapeHtml((q.options && q.options[idx]) || '')}"
                                   oninput="updateEditActQuestion(${i}, 'opt${idx}', this.value)"
                                   class="form-input"
                                   placeholder="Вариант ${idx + 1}" />
                        </div>
                    `).join('')}
                </div>`;

        return `
            <div class="p-4 rounded-xl relative"
                 style="background:var(--cream-50); border:1px solid var(--line);">
                <button type="button"
                        onclick="removeEditActQuestion(${i})"
                        class="btn-icon absolute top-2 right-2"
                        title="Удалить вопрос">
                    <i class="fas fa-times"></i>
                </button>

                <div class="form-group">
                    <label class="form-label">Вопрос #${i + 1}</label>
                    <input type="text"
                           value="${escapeHtml(q.text)}"
                           oninput="updateEditActQuestion(${i}, 'text', this.value)"
                           class="form-input"
                           placeholder="Текст вопроса" />
                </div>

                ${typeSwitcher}
                ${body}
            </div>
        `;
    }).join('');
}

// ============ ЗАГРУЗКА ФАЙЛОВ В СЕЛЕКТЫ ============
async function loadLectureFilesForSelect(selectId, currentValue) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const res = await api('/api/teacher/lectures/files');
    const files = res.ok && Array.isArray(res.data) ? res.data : [];

    const opts = ['<option value="">-- Без файла (только текст) --</option>'];
    for (const f of files) {
        opts.push(`<option value="${escapeHtml(f)}" ${f === currentValue ? 'selected' : ''}>${escapeHtml(f)}</option>`);
    }
    sel.innerHTML = opts.join('');
}

async function loadTaskFilesForSelect(selectId, currentValue) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const res = await api('/api/teacher/tasks/files');
    const files = res.ok && Array.isArray(res.data) ? res.data : [];

    const opts = ['<option value="">-- Не использовать --</option>'];
    for (const f of files) {
        opts.push(`<option value="${escapeHtml(f)}" ${f === currentValue ? 'selected' : ''}>${escapeHtml(f)}</option>`);
    }
    sel.innerHTML = opts.join('');
}

// ============ ВЫБОР ФАЙЛА С КОМПЬЮТЕРА ============
async function handleFileSelect(input) {
    if (!input.files || !input.files.length) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = () => {
        _selectedFileData = reader.result.split(',')[1];
        _selectedFileName = file.name;
        _selectedFileType = file.type || 'application/octet-stream';
        const disp = document.getElementById('fileNameDisplay');
        if (disp) disp.textContent = file.name;
    };
    reader.readAsDataURL(file);
}

async function handleEditActFileSelect(input) {
    if (!input.files || !input.files.length) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = () => {
        _editActFileData = reader.result.split(',')[1];
        _editActFileName = file.name;
        _editActFileType = file.type || 'application/octet-stream';
        const disp = document.getElementById('editActFileNameDisplay');
        if (disp) disp.textContent = file.name;
    };
    reader.readAsDataURL(file);
}

// ============ ПРОВЕРКА РАБОТ (преподаватель) ============
function renderTeacherSubmissions() {
    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-camera"></i></div>
                <div class="page-header-text grow">
                    <h1>Проверка работ</h1>
                    <p>Фото решений задач от студентов</p>
                </div>
            </div>
            <div id="submissionsList" class="space-y-4">
                <div class="panel"><div class="panel-body">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div></div>
            </div>
        </div>
    `;
}

async function loadTeacherSubmissions() {
    const c = document.getElementById('submissionsList');
    if (!c) return;

    const { ok, data } = await api('/api/teacher/submissions');
    if (!ok) {
        c.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить работы</div>
            </div>`;
        return;
    }

    const subs = data.submissions || [];

    if (!subs.length) {
        c.innerHTML = emptyState(
            'fa-camera',
            'Работ пока нет',
            'Как только студенты пришлют решения — они появятся здесь'
        );
        return;
    }

    c.innerHTML = subs.map(s => {
        const checked = Number(s.checked);
        const photosHtml = s.photos && s.photos.length
            ? `<div class="flex flex-wrap gap-3">
                ${s.photos.map(p => `
                    <img src="data:image/jpeg;base64,${p.photo_data}"
                         class="photo-thumb"
                         style="width:140px; height:140px;"
                         onclick="openPhotoModal(this.src)" />
                `).join('')}
            </div>`
            : '<span class="text-xs text-mute">Студент не прикрепил фото</span>';

        return `
            <div class="panel">
                <div class="panel-header flex-wrap">
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">
                            ${escapeHtml(s.username)}
                        </div>
                        <div class="text-xs text-mute">
                            ${escapeHtml(s.title)} · ${formatDate(s.completed_at)}
                        </div>
                    </div>
                    <div class="flex gap-2 flex-wrap">
                        <button onclick="checkSubmission(${s.student_id}, ${s.activity_id}, 1)"
                                class="btn btn-sm ${checked === 1 ? 'btn-primary' : 'btn-secondary'}">
                            <i class="fas fa-check"></i> Верно
                        </button>
                        <button onclick="checkSubmission(${s.student_id}, ${s.activity_id}, 2)"
                                class="btn btn-sm ${checked === 2 ? 'btn-danger' : 'btn-secondary'}">
                            <i class="fas fa-times"></i> Неверно
                        </button>
                        <button onclick="checkSubmission(${s.student_id}, ${s.activity_id}, 0)"
                                class="btn btn-ghost btn-sm"
                                title="Сбросить проверку">
                            <i class="fas fa-undo"></i>
                        </button>
                    </div>
                </div>
                <div class="panel-body">
                    ${photosHtml}
                </div>
            </div>
        `;
    }).join('');
}

async function checkSubmission(studentId, activityId, verdict) {
    const res = await api('/api/teacher/completions/check', {
        method: 'PATCH',
        body: JSON.stringify({ studentId, activityId, verdict })
    });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось обновить статус');
        return;
    }
    await loadTeacherSubmissions();
}

// ============ НАВИГАЦИЯ / РЕНДЕР / ИНИЦИАЛИЗАЦИЯ ============
function ensureAppRoot() {
    let root = document.getElementById('app');
    if (!root) {
        root = document.createElement('div');
        root.id = 'app';
        document.body.appendChild(root);
    }
    return root;
}

function render() {
    const root = ensureAppRoot();

    if (!state.isAuthenticated) {
        if (state.currentPage === 'register') {
            root.innerHTML = renderRegisterPage();
        } else {
            root.innerHTML = renderLoginPage();
        }
        return;
    }

    const pageRenderers = {
        'materials': renderMaterialsPage,
        'activity': renderActivityPage,
        'leaderboard': renderLeaderboardPage,
        'profile': renderProfilePage,
        'teacher': renderTeacherHome,
        'teacher-students': renderTeacherStudents,
        'teacher-materials': renderTeacherMaterials,
        'teacher-submissions': renderTeacherSubmissions
    };

    const renderer = pageRenderers[state.currentPage] || (
        state.role === 'teacher' ? renderTeacherMaterials : renderMaterialsPage
    );

    root.innerHTML = renderHeader() + renderer();
}

async function loadCurrentPage() {
    if (!state.isAuthenticated) return;

    try {
        switch (state.currentPage) {
            case 'materials':
                await loadMaterials();
                break;
            case 'activity':
                await loadActivity();
                break;
            case 'leaderboard':
                await loadLeaderboard();
                break;
            case 'profile':
                await loadProfilePage();
                break;
            case 'teacher':
                await loadTeacherHomeStats();
                break;
            case 'teacher-students':
                await loadJournal(state.teacherGroupFilter);
                break;
            case 'teacher-materials':
                await loadTeacherMaterials();
                break;
            case 'teacher-submissions':
                await loadTeacherSubmissions();
                break;
        }
    } catch (e) {
        console.error('loadCurrentPage error:', e);
    }
}

async function navigate(page, params = {}) {
    state.currentPage = page;
    if (params && params.id !== undefined) {
        state.activityId = Number(params.id);
    }
    render();
    await loadCurrentPage();
}

async function logout() {
    try {
        await api('/api/logout', { method: 'POST' });
    } catch (e) {}

    state.isAuthenticated = false;
    state.role = null;
    state.currentUser = null;
    state.userId = null;
    state.userMeta = null;
    state.experience = 0;
    state.activityId = null;
    state.currentPage = 'login';
    render();
}

// ============ ФОРМЫ ============
async function handleLoginSubmit(form) {
    const username = form.querySelector('#loginUsername')?.value || '';
    const password = form.querySelector('#loginPassword')?.value || '';
    const role = state.loginRole;

    const errEl = form.querySelector('#loginError');
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }

    const res = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, role })
    });

    if (!res.ok) {
        if (errEl) {
            errEl.textContent = res.data?.message || 'Ошибка входа';
            errEl.classList.remove('hidden');
        }
        return;
    }

    state.isAuthenticated = true;
    state.role = res.data.role;
    state.userId = res.data.userId;
    state.currentUser = res.data.username;

    if (res.data.role === 'student') {
        state.userMeta = {
            course: res.data.course,
            semester: res.data.semester,
            group: res.data.group
        };
        state.experience = 0;
        state.currentPage = 'materials';
    } else {
        state.currentPage = 'teacher-materials';
    }

    render();
    await loadCurrentPage();
}

async function handleRegisterSubmit(form) {
    const username = form.querySelector('#registerUsername')?.value.trim() || '';
    const password = form.querySelector('#registerPassword')?.value || '';
    const confirm = form.querySelector('#registerConfirmPassword')?.value || '';
    const course = form.querySelector('#registerCourse')?.value;
    const semester = form.querySelector('#registerSemester')?.value;

    const errEl = form.querySelector('#registerError');
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }

    if (password !== confirm) {
        if (errEl) {
            errEl.textContent = 'Пароли не совпадают';
            errEl.classList.remove('hidden');
        }
        return;
    }

    const res = await api('/api/register', {
        method: 'POST',
        body: JSON.stringify({ username, password, course, semester })
    });

    if (!res.ok) {
        if (errEl) {
            errEl.textContent = res.data?.message || 'Ошибка регистрации';
            errEl.classList.remove('hidden');
        }
        return;
    }

    // Авто-вход после регистрации
    const loginRes = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, role: 'student' })
    });

    if (loginRes.ok) {
        state.isAuthenticated = true;
        state.role = 'student';
        state.userId = loginRes.data.userId;
        state.currentUser = loginRes.data.username;
        state.userMeta = {
            course: loginRes.data.course,
            semester: loginRes.data.semester,
            group: loginRes.data.group
        };
        state.currentPage = 'materials';
        render();
        await loadCurrentPage();
    } else {
        state.currentPage = 'login';
        render();
    }
}

async function handleChangePasswordSubmit(form) {
    const currentPassword = form.querySelector('#currentPassword')?.value || '';
    const newPassword = form.querySelector('#newPassword')?.value || '';

    const errEl = form.querySelector('#changePassError');
    const okEl = form.querySelector('#changePassSuccess');
    if (errEl) errEl.classList.add('hidden');
    if (okEl) okEl.classList.add('hidden');

    const res = await api('/api/profile/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
    });

    if (!res.ok) {
        if (errEl) {
            errEl.textContent = res.data?.message || 'Ошибка';
            errEl.classList.remove('hidden');
        }
        return;
    }

    if (okEl) {
        okEl.textContent = 'Пароль обновлён';
        okEl.classList.remove('hidden');
    }
    form.reset();
}

async function handleTeacherPasswordSubmit(form) {
    const currentPassword = form.querySelector('#teacherCurrentPassword')?.value || '';
    const newPassword = form.querySelector('#teacherNewPassword')?.value || '';

    const errEl = form.querySelector('#teacherPassError');
    const okEl = form.querySelector('#teacherPassSuccess');
    if (errEl) errEl.classList.add('hidden');
    if (okEl) okEl.classList.add('hidden');

    const res = await api('/api/teacher/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
    });

    if (!res.ok) {
        if (errEl) {
            errEl.textContent = res.data?.message || 'Ошибка';
            errEl.classList.remove('hidden');
        }
        return;
    }

    if (okEl) {
        okEl.textContent = 'Пароль обновлён';
        okEl.classList.remove('hidden');
    }
    form.reset();
}

async function handleAddLectureSubmit(form) {
    const groups = Array.from(form.querySelectorAll('.lec-group-cb:checked')).map(cb => cb.value);
    const title = form.querySelector('#lecTitle')?.value.trim() || '';
    const content = form.querySelector('#lecContent')?.value || '';
    const fileName = form.querySelector('#lecFileName')?.value || '';

    if (!groups.length) {
        alert('Выберите хотя бы одну группу');
        return;
    }

    const res = await api('/api/teacher/lectures', {
        method: 'POST',
        body: JSON.stringify({ groups, title, content, fileName: fileName || null })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка');
        return;
    }

    closeAddLectureModal();
    await loadTeacherMaterials();
}

async function handleEditLectureSubmit(form) {
    const id = Number(form.dataset.editId);
    const course = Number(form.querySelector('#editLecCourse')?.value);
    const semester = Number(form.querySelector('#editLecSemester')?.value);
    const title = form.querySelector('#editLecTitle')?.value.trim() || '';
    const content = form.querySelector('#editLecContent')?.value || '';
    const fileName = form.querySelector('#editLecFileName')?.value || '';

    const res = await api(`/api/teacher/lectures/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ course, semester, title, content, fileName: fileName || null })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка');
        return;
    }

    document.getElementById('editLectureModal')?.remove();
    await loadTeacherMaterials();
}

async function handleAddActivitySubmit(form) {
    const groups = Array.from(form.querySelectorAll('.act-group-cb:checked')).map(cb => cb.value);
    const type = form.querySelector('#actType')?.value;
    const xp = Number(form.querySelector('#actXp')?.value) || 10;
    const title = form.querySelector('#actTitle')?.value.trim() || '';
    const description = form.querySelector('#actDesc')?.value || '';
    const correct_answer = form.querySelector('#actCorrectAnswer')?.value || '';
    const serverFileName = form.querySelector('#actServerFileName')?.value || '';
    const time_limit = form.querySelector('#actTimeLimit')?.value;

    if (!groups.length) {
        alert('Выберите хотя бы одну группу');
        return;
    }

    const isQuiz = type === 'test' || type === 'quiz';

    const payload = {
        groups, type, xp, title, description,
        correct_answer: type === 'custom' ? (correct_answer || null) : null,
        serverFileName: serverFileName || null,
        time_limit: time_limit ? Number(time_limit) : null,
        questions: isQuiz ? _tempQuestions : []
    };

    if (_selectedFileData) {
        payload.fileData = _selectedFileData;
        payload.fileName = _selectedFileName;
        payload.fileType = _selectedFileType;
    }

    const res = await api('/api/teacher/activities', {
        method: 'POST',
        body: JSON.stringify(payload)
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка');
        return;
    }

    closeAddActivityModal();
    await loadTeacherMaterials();
}

async function handleEditActivitySubmit(form) {
    const id = Number(form.dataset.editId);
    const course = Number(form.querySelector('#editActCourse')?.value);
    const semester = Number(form.querySelector('#editActSemester')?.value);
    const type = form.querySelector('#editActType')?.value;
    const xp = Number(form.querySelector('#editActXp')?.value) || 10;
    const title = form.querySelector('#editActTitle')?.value.trim() || '';
    const description = form.querySelector('#editActDesc')?.value || '';
    const correct_answer = form.querySelector('#editActCorrectAnswer')?.value || '';
    const serverFileName = form.querySelector('#editActServerFileName')?.value || '';
    const time_limit = form.querySelector('#editActTimeLimit')?.value;

    const isQuiz = type === 'test' || type === 'quiz';

    const payload = {
        course, semester, type, xp, title, description,
        correct_answer: type === 'custom' ? (correct_answer || null) : null,
        serverFileName: serverFileName || null,
        time_limit: time_limit ? Number(time_limit) : null,
        questions: isQuiz ? _editTempQuestions : []
    };

    if (_editActFileData) {
        payload.fileData = _editActFileData;
        payload.fileName = _editActFileName;
        payload.fileType = _editActFileType;
    }

    const res = await api(`/api/teacher/activities/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка');
        return;
    }

    document.getElementById('editActivityModal')?.remove();
    await loadTeacherMaterials();
}

// ============ ДЕЛЕГИРОВАНИЕ SUBMIT ============
document.addEventListener('submit', async (e) => {
    const id = e.target.id;
    if (!id) return;

    const handlers = {
        loginForm: handleLoginSubmit,
        registerForm: handleRegisterSubmit,
        changePasswordForm: handleChangePasswordSubmit,
        teacherPasswordForm: handleTeacherPasswordSubmit,
        addLectureForm: handleAddLectureSubmit,
        editLectureForm: handleEditLectureSubmit,
        addActivityForm: handleAddActivitySubmit,
        editActivityForm: handleEditActivitySubmit
    };

    if (handlers[id]) {
        e.preventDefault();
        try {
            await handlers[id](e.target);
        } catch (err) {
            console.error('submit handler error:', id, err);
            alert('Ошибка: ' + (err.message || 'неизвестная'));
        }
    }
});

// ============ ИНИЦИАЛИЗАЦИЯ ============
async function init() {
    // Пробуем студента
    try {
        const studentRes = await api('/api/profile');
        if (studentRes.ok && studentRes.data && studentRes.data.id) {
            state.isAuthenticated = true;
            state.role = 'student';
            state.userId = studentRes.data.id;
            state.currentUser = studentRes.data.username;
            state.userMeta = {
                course: studentRes.data.course,
                semester: studentRes.data.semester,
                group: studentRes.data.group_label
            };
            state.experience = Number(studentRes.data.experience) || 0;
            state.currentPage = 'materials';
            render();
            await loadCurrentPage();
            return;
        }
    } catch (e) {}

    // Пробуем преподавателя
    try {
        const teacherRes = await api('/api/teacher/profile');
        if (teacherRes.ok && teacherRes.data && teacherRes.data.id) {
            state.isAuthenticated = true;
            state.role = 'teacher';
            state.userId = teacherRes.data.id;
            state.currentUser = teacherRes.data.username;
            state.currentPage = 'teacher-materials';
            render();
            await loadCurrentPage();
            return;
        }
    } catch (e) {}

    // Не авторизован
    state.isAuthenticated = false;
    state.currentPage = 'login';
    render();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}