// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',   // 'login', 'register', 'profile', 'materials', 'teacher'
    teacherTab: 'students', // 'students', 'materials'
    loginRole: 'student',
    isAuthenticated: false,
    role: null,
    currentUser: null,
    userId: null,
    userMeta: null
};

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr.replace(' ', 'T') + 'Z');
        return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return dateStr; }
}

async function api(path, opts = {}) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
    let data = null;
    try { data = await res.json(); } catch {}
    return { ok: res.ok, data: data || {}, status: res.status };
}

// ============ ШАПКА ============
function renderHeader() {
    if (!state.isAuthenticated) return '';
    const isTeacher = state.role === 'teacher';
    const homePage = isTeacher ? 'teacher' : 'materials';
    const profilePage = isTeacher ? 'teacher' : 'profile';

    return `
        <header class="sticky top-0 z-50 bg-sand-50/90 backdrop-blur-md border-b border-sand-300">
            <div class="w-full px-4 xl:px-6 2xl:px-8 py-3">
                <div class="flex items-center justify-between gap-4">
                    <div class="flex items-center gap-3">
                        <button onclick="navigate('${homePage}')" class="flex items-center gap-2 group">
                            <div class="w-9 h-9 rounded-lg bg-peach-400 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                                <i class="fas fa-shield-alt text-white text-sm"></i>
                            </div>
                            <div class="text-left hidden sm:block">
                                <div class="font-extrabold text-ink leading-tight">Новый<span class="text-peach-500">Сайт</span></div>
                                <div class="text-[10px] uppercase tracking-wider text-mute font-semibold">${isTeacher ? 'Преподаватель' : 'Студент'}</div>
                            </div>
                        </button>
                    </div>
                    <div class="flex items-center gap-2">
                        <button onclick="navigate('${profilePage}')" class="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-peach-50 transition" title="${isTeacher ? 'Панель управления' : 'Мой профиль'}">
                            <div class="w-9 h-9 rounded-full bg-peach-100 flex items-center justify-center border border-peach-200">
                                <i class="fas fa-user text-peach-600 text-sm"></i>
                            </div>
                            <span class="hidden md:inline text-sm text-ink font-medium">${escapeHtml(state.currentUser || '')}</span>
                        </button>
                        <button onclick="logout()" class="px-2 py-2 text-blush-500 hover:bg-blush-50 rounded-lg transition" title="Выйти">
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
    const tabBase = 'flex-1 py-3 font-semibold border-b-2 transition text-sm flex items-center justify-center gap-2';
    return `
        <div class="min-h-screen flex items-center justify-center p-4">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-6">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-peach-100 rounded-2xl mb-4 mx-auto"><i class="fas fa-shield-alt text-peach-500 text-2xl"></i></div>
                        <h1 class="text-2xl font-bold mb-1 text-ink">Вход в систему</h1>
                        <p class="text-mute text-sm">Выберите роль для продолжения</p>
                    </div>
                    <div class="flex border-b border-sand-200 mb-6">
                        <button type="button" onclick="switchLoginRole('student')" class="${tabBase} ${isStudent ? 'border-peach-400 text-peach-600' : 'border-transparent text-mute hover:text-ink'}">
                            <i class="fas fa-user-graduate"></i><span>Студент</span>
                        </button>
                        <button type="button" onclick="switchLoginRole('teacher')" class="${tabBase} ${!isStudent ? 'border-peach-400 text-peach-600' : 'border-transparent text-mute hover:text-ink'}">
                            <i class="fas fa-chalkboard-teacher"></i><span>Преподаватель</span>
                        </button>
                    </div>
                    <form id="loginForm" class="space-y-5">
                        <div id="loginError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="loginUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-peach-400 focus:ring-2 focus:ring-peach-200 outline-none transition text-ink placeholder-mute" placeholder="username" autocomplete="username" required />
                                <i class="fas fa-user absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="loginPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-peach-400 focus:ring-2 focus:ring-peach-200 outline-none transition text-ink placeholder-mute" placeholder="••••••••" autocomplete="current-password" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 neon-button flex items-center justify-center gap-2"><i class="fas fa-sign-in-alt"></i><span>Войти как ${isStudent ? 'студент' : 'преподаватель'}</span></button>
                        ${isStudent ? `
                            <div class="text-center pt-4 border-t border-sand-200">
                                <p class="text-mute text-sm">Нет аккаунта? <a href="#" onclick="navigate('register')" class="text-peach-600 font-medium hover:text-peach-700">Зарегистрируйтесь</a></p>
                            </div>
                        ` : `
                            <div class="text-center pt-4 border-t border-sand-200">
                                <p class="text-mute text-xs">Учётная запись преподавателя создаётся администратором.</p>
                            </div>
                        `}
                    </form>
                </div>
            </div>
        </div>
    `;
}

// ============ РЕГИСТРАЦИЯ ============
function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-mint-100 rounded-2xl mb-4 mx-auto"><i class="fas fa-user-plus text-mint-600 text-2xl"></i></div>
                        <h1 class="text-2xl font-bold mb-2 text-ink">Регистрация студента</h1>
                    </div>
                    <form id="registerForm" class="space-y-4">
                        <div id="registerError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="registerUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg outline-none" placeholder="username" required />
                                <i class="fas fa-user-tag absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Курс</label>
                                <select id="registerCourse" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg outline-none" required>
                                    <option value="">Выберите</option>
                                    <option value="3">3 курс</option>
                                    <option value="4">4 курс</option>
                                </select>
                            </div>
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Семестр</label>
                                <select id="registerSemester" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg outline-none" required>
                                    <option value="">Сначала курс</option>
                                </select>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="registerPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg outline-none" placeholder="мин. 6 символов" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Подтверждение пароля</label>
                            <div class="relative">
                                <input type="password" id="registerConfirmPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg outline-none" placeholder="повторите пароль" required />
                                <i class="fas fa-redo absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 btn-primary flex items-center justify-center gap-2"><i class="fas fa-user-plus"></i><span>Создать аккаунт</span></button>
                        <div class="text-center pt-2 border-t border-sand-200">
                            <p class="text-mute text-sm">Есть аккаунт? <a href="#" onclick="navigate('login')" class="text-peach-600 font-medium">Войдите</a></p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

// ============ ПРОФИЛЬ ============
function renderProfilePage() {
    const meta = state.userMeta || {};
    return `
        <div class="w-full px-4 xl:px-6 2xl:px-8 py-8 fade-in flex justify-center">
            <div class="w-full max-w-4xl">
                <div class="mb-10 text-center">
                    <h1 class="text-3xl font-bold mb-2 text-ink">Личный кабинет</h1>
                    <p class="text-mute">Управление вашим аккаунтом</p>
                </div>
                <div class="grid md:grid-cols-2 gap-6">
                    <div class="cyber-card p-6 flex flex-col">
                        <div class="flex items-center mb-6 flex-wrap gap-4">
                            <div class="w-16 h-16 rounded-2xl bg-peach-100 flex items-center justify-center"><i class="fas fa-user text-peach-600 text-2xl"></i></div>
                            <div class="flex-1 min-w-0">
                                <h2 class="text-xl font-bold text-ink">${escapeHtml(state.currentUser || '')}</h2>
                                <p class="text-mute text-sm">Группа ${escapeHtml(meta.group || '')}</p>
                            </div>
                        </div>
                        <div class="bg-sand-50 rounded-lg p-4 border border-sand-200">
                            <h3 class="font-semibold text-ink mb-2">Данные профиля</h3>
                            <div class="space-y-1 text-sm text-mute">
                                <p>Логин: <span class="font-bold text-ink">${escapeHtml(state.currentUser || '')}</span></p>
                                <p>Курс: <span class="font-bold text-ink">${escapeHtml(String(meta.course ?? ''))}</span></p>
                                <p>Семестр: <span class="font-bold text-ink">${escapeHtml(String(meta.semester ?? ''))}</span></p>
                                <p>ID: <span class="font-bold text-ink">${state.userId ?? ''}</span></p>
                            </div>
                        </div>
                    </div>
                    <div class="cyber-card p-6">
                        <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                        <form id="changePasswordForm" class="space-y-4">
                            <div id="changePassError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                            <div id="changePassSuccess" class="hidden bg-mint-50 border border-mint-200 text-mint-600 p-3 rounded-lg text-sm"></div>
                            <div class="space-y-1">
                                <label class="block text-sm font-medium text-ink">Текущий пароль</label>
                                <input type="password" id="currentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" required />
                            </div>
                            <div class="space-y-1">
                                <label class="block text-sm font-medium text-ink">Новый пароль</label>
                                <input type="password" id="newPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" required />
                            </div>
                            <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500 transition font-medium">Обновить пароль</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ============ УЧЕБНЫЙ МАТЕРИАЛ (СТУДЕНТ) ============
function renderMaterialsPage() {
    return `
        <div class="w-full px-4 xl:px-6 2xl:px-8 py-8 fade-in flex justify-center">
            <div class="w-full max-w-5xl">
                <div class="mb-8">
                    <h1 class="text-3xl font-bold mb-2 text-ink">Учебный материал</h1>
                    <p class="text-mute">Группа ${state.userMeta ? escapeHtml(state.userMeta.group).replace('-', '.') : ''}</p>
                </div>

                <!-- СЕКЦИЯ: ЛЕКЦИИ -->
                <div class="mb-12">
                    <div class="flex items-center gap-3 mb-6">
                        <div class="w-10 h-10 rounded-lg bg-mint-100 flex items-center justify-center">
                            <i class="fas fa-book text-mint-600"></i>
                        </div>
                        <h2 class="text-2xl font-bold text-ink">Теория</h2>
                    </div>
                    <div id="lecturesList" class="space-y-4">
                        <p class="text-mute">Загрузка...</p>
                    </div>
                </div>

                <!-- СЕКЦИЯ: АКТИВНОСТИ -->
                <div>
                    <div class="flex items-center gap-3 mb-6">
                        <div class="w-10 h-10 rounded-lg bg-peach-100 flex items-center justify-center">
                            <i class="fas fa-tasks text-peach-600"></i>
                        </div>
                        <h2 class="text-2xl font-bold text-ink">Активности</h2>
                    </div>
                    <div id="activitiesList" class="space-y-8">
                        <p class="text-mute">Загрузка...</p>
                    </div>
                </div>
            </div>
        </div>
    `;
}

async function loadLectures() {
    if (!state.userMeta) return;
    const { ok, data } = await api(`/api/lectures?course=${state.userMeta.course}&semester=${state.userMeta.semester}`);
    const container = document.getElementById('lecturesList');
    if (!container) return;
    if (!ok || !data.length) {
        container.innerHTML = '<p class="text-mute">Лекций пока нет.</p>';
        return;
    }
    container.innerHTML = data.map(l => `
        <div class="cyber-card p-6">
            <h3 class="text-lg font-bold text-ink mb-2">${escapeHtml(l.title)}</h3>
            <div class="text-sm text-mute whitespace-pre-wrap">${escapeHtml(l.content)}</div>
        </div>
    `).join('');
}

async function loadActivities() {
    if (!state.userMeta) return;
    const { ok, data } = await api(`/api/activities?course=${state.userMeta.course}&semester=${state.userMeta.semester}`);
    const container = document.getElementById('activitiesList');
    if (!container) return;

    if (!ok || !data.length) {
        container.innerHTML = '<p class="text-mute">Активностей пока нет.</p>';
        return;
    }

    const groupLabel = state.userMeta.group.replace('-', '.');
    const is31 = state.userMeta.group === '3-1';

    // Определяем порядок и названия блоков
    const types = [
        { key: 'custom', label: 'Задачи', icon: 'fa-file-alt', color: 'text-mint-600', bg: 'bg-mint-100' },
        ...(is31 ? [{ key: 'cipher', label: 'Задачи на шифры', icon: 'fa-key', color: 'text-blush-600', bg: 'bg-blush-100' }] : []),
        { key: 'quiz', label: 'Квизы', icon: 'fa-question-circle', color: 'text-peach-600', bg: 'bg-peach-100' },
        { key: 'game', label: 'Своя игра', icon: 'fa-gamepad', color: 'text-mint-600', bg: 'bg-mint-100' }
    ];

    let html = '';

    for (const t of types) {
        const items = data.filter(a => a.type === t.key);
        if (!items.length) continue; // Пропускаем пустые разделы

        html += `
            <div class="mb-6">
                <h3 class="text-xl font-bold text-ink mb-4 flex items-center gap-2">
                    <span class="w-8 h-8 rounded-lg ${t.bg} flex items-center justify-center">
                        <i class="fas ${t.icon} ${t.color} text-sm"></i>
                    </span>
                    ${t.label}
                </h3>
                <div class="grid md:grid-cols-2 gap-4">
                    ${items.map(a => `
                        <div class="cyber-card p-5 flex flex-col">
                            <h4 class="font-bold text-ink mb-2">${escapeHtml(a.title)}</h4>
                            <p class="text-sm text-mute flex-1 whitespace-pre-wrap">${escapeHtml(a.description || '')}</p>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    if (!html) {
        html = '<p class="text-mute">Активностей пока нет.</p>';
    }

    container.innerHTML = html;
}

// ============ ПАНЕЛЬ ПРЕПОДАВАТЕЛЯ ============
function renderTeacherDashboard() {
    const tabs = `
        <div class="flex gap-4 mb-6 border-b border-sand-200 pb-2">
            <button onclick="switchTeacherTab('students')" class="font-bold pb-2 ${state.teacherTab === 'students' ? 'text-peach-600 border-b-2 border-peach-600' : 'text-mute'}">Студенты</button>
            <button onclick="switchTeacherTab('materials')" class="font-bold pb-2 ${state.teacherTab === 'materials' ? 'text-peach-600 border-b-2 border-peach-600' : 'text-mute'}">Учебный материал</button>
        </div>
    `;

    let content = '';
    if (state.teacherTab === 'students') {
        content = `
            <div id="teacherStats" class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"></div>
            <div class="cyber-card p-6">
                <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 class="text-lg font-bold text-ink">Список студентов</h2>
                    <div class="flex gap-2">
                        <button onclick="loadStudents()" class="btn-ghost text-sm py-2 px-3"><i class="fas fa-sync-alt mr-1"></i>Обновить</button>
                        <button onclick="cleanupAll()" class="text-sm py-2 px-3 rounded-lg bg-blush-500 text-white hover:bg-blush-600">Удалить всех</button>
                    </div>
                </div>
                <div id="studentsList" class="space-y-4">Загрузка...</div>
            </div>
            <div class="cyber-card p-6 max-w-lg mt-6">
                <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                <form id="teacherPasswordForm" class="space-y-4">
                    <div id="teacherPassError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                    <div id="teacherPassSuccess" class="hidden bg-mint-50 border border-mint-200 text-mint-600 p-3 rounded-lg text-sm"></div>
                    <div class="space-y-1">
                        <label class="block text-sm font-medium text-ink">Текущий пароль</label>
                        <input type="password" id="teacherCurrentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" required />
                    </div>
                    <div class="space-y-1">
                        <label class="block text-sm font-medium text-ink">Новый пароль</label>
                        <input type="password" id="teacherNewPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" required />
                    </div>
                    <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500 font-medium">Обновить пароль</button>
                </form>
            </div>
        `;
    } else if (state.teacherTab === 'materials') {
        content = `
            <div class="grid md:grid-cols-2 gap-6">
                <!-- КОЛОНКА ЛЕКЦИЙ -->
                <div>
                    <div class="cyber-card p-6 mb-6">
                        <h3 class="font-bold mb-4 flex items-center gap-2"><i class="fas fa-book text-mint-600"></i>Добавить лекцию</h3>
                        <form id="addLectureForm" class="space-y-3">
                            <div class="grid grid-cols-2 gap-2">
                                <select id="lecCourse" class="w-full px-3 py-2 border rounded-lg outline-none" required>
                                    <option value="3">3 курс</option><option value="4">4 курс</option>
                                </select>
                                <select id="lecSemester" class="w-full px-3 py-2 border rounded-lg outline-none" required>
                                    <option value="1">1 семестр</option><option value="2">2 семестр</option>
                                </select>
                            </div>
                            <input type="text" id="lecTitle" class="w-full px-3 py-2 border rounded-lg outline-none" placeholder="Заголовок" required />
                            <textarea id="lecContent" class="w-full px-3 py-2 border rounded-lg outline-none" rows="6" placeholder="Текст лекции..." required></textarea>
                            <button type="submit" class="w-full py-2 bg-mint-500 text-white rounded-lg hover:bg-mint-600">Создать лекцию</button>
                        </form>
                    </div>
                    <h3 class="font-bold text-ink mb-3">Все лекции</h3>
                    <div id="teacherLecturesList" class="space-y-3">Загрузка...</div>
                </div>

                <!-- КОЛОНКА АКТИВНОСТЕЙ -->
                <div>
                    <div class="cyber-card p-6 mb-6">
                        <h3 class="font-bold mb-4 flex items-center gap-2"><i class="fas fa-tasks text-peach-600"></i>Добавить активность</h3>
                        <form id="addActivityForm" class="space-y-3">
                            <div class="grid grid-cols-2 gap-2">
                                <select id="actCourse" class="w-full px-3 py-2 border rounded-lg outline-none" required>
                                    <option value="3">3 курс</option><option value="4">4 курс</option>
                                </select>
                                <select id="actSemester" class="w-full px-3 py-2 border rounded-lg outline-none" required>
                                    <option value="1">1 семестр</option><option value="2">2 семестр</option>
                                </select>
                            </div>
                            <select id="actType" class="w-full px-3 py-2 border rounded-lg outline-none" required>
                                <option value="custom">Задача</option>
                                <option value="cipher">Задача на шифр</option>
                                <option value="quiz">Квиз</option>
                                <option value="game">Своя игра</option>
                            </select>
                            <input type="text" id="actTitle" class="w-full px-3 py-2 border rounded-lg outline-none" placeholder="Название" required />
                            <textarea id="actDesc" class="w-full px-3 py-2 border rounded-lg outline-none" rows="4" placeholder="Описание / условие..." required></textarea>
                            <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500">Создать активность</button>
                        </form>
                    </div>
                    <h3 class="font-bold text-ink mb-3">Все активности</h3>
                    <div id="teacherActivitiesList" class="space-y-3">Загрузка...</div>
                </div>
            </div>
        `;
    }

    return `
        <div class="w-full px-4 xl:px-6 2xl:px-8 py-8 fade-in flex justify-center">
            <div class="w-full max-w-6xl">
                <h1 class="text-3xl font-bold mb-6 text-ink">Панель преподавателя</h1>
                ${tabs}
                ${content}
            </div>
        </div>`;
}

function switchTeacherTab(tab) { state.teacherTab = tab; renderApp(); }

async function loadStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const container = document.getElementById('teacherStats');
    if (!container) return;
    const groups = data.groups || [];
    const total = data.total || 0;
    container.innerHTML = [
        `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">Всего</div><div class="text-2xl font-bold text-ink">${total}</div></div>`,
        ...groups.map(g => `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">${escapeHtml(g.group_label).replace('-', '.')}</div><div class="text-2xl font-bold text-ink">${g.count}</div></div>`)
    ].join('');
}

async function loadStudents() {
    const { ok, data } = await api('/api/teacher/students');
    if (!ok) return;
    const container = document.getElementById('studentsList');
    if (!container) return;
    const students = data.students || [];
    if (!students.length) { container.innerHTML = `<p class="text-mute">Студентов нет</p>`; return; }
    const groups = {};
    for (const s of students) (groups[s.group_label] = groups[s.group_label] || []).push(s);
    container.innerHTML = Object.entries(groups).map(([group, list]) => `
        <div class="border border-sand-200 rounded-lg p-4 bg-sand-50">
            <div class="flex justify-between items-center mb-3 flex-wrap gap-2">
                <h3 class="font-bold text-ink">Группа ${escapeHtml(group).replace('-', '.')} <span class="text-mute font-normal">(${list.length})</span></h3>
                <button onclick="cleanupGroup('${group}')" class="text-sm text-blush-500 font-medium"><i class="fas fa-trash mr-1"></i>Удалить группу</button>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-sm">
                    <tbody>
                        ${list.map(s => `
                            <tr class="border-b border-sand-200 last:border-0">
                                <td class="py-2 pr-3 text-mute">${s.id}</td>
                                <td class="py-2 pr-3 font-medium text-ink">${escapeHtml(s.username)}</td>
                                <td class="py-2 pr-3 text-mute">${escapeHtml(formatDate(s.registration_date))}</td>
                                <td class="py-2 text-right"><button onclick="deleteStudent(${s.id})" class="text-blush-500"><i class="fas fa-times"></i></button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `).join('');
}

async function deleteStudent(id) {
    if (!confirm('Удалить студента?')) return;
    await api(`/api/teacher/students/${id}`, { method: 'DELETE' });
    loadStudents(); loadStats();
}

async function cleanupGroup(group) {
    if (!confirm(`Удалить группу ${group}?`)) return;
    if (!confirm(`Точно удалить?`)) return;
    await api('/api/teacher/students/cleanup', { method: 'POST', body: JSON.stringify({ group, confirm: 'DELETE' }) });
    loadStudents(); loadStats();
}

async function cleanupAll() {
    if (!confirm('Удалить ВСЕХ студентов?')) return;
    if (!confirm('Точно?')) return;
    await api('/api/teacher/students/cleanup', { method: 'POST', body: JSON.stringify({ confirm: 'DELETE' }) });
    loadStudents(); loadStats();
}

async function loadTeacherLectures() {
    const { ok, data } = await api('/api/lectures');
    const container = document.getElementById('teacherLecturesList');
    if (!container) return;
    if (!ok || !data.length) { container.innerHTML = '<p class="text-mute text-sm">Пусто.</p>'; return; }
    container.innerHTML = data.map(l => `
        <div class="cyber-card p-3 flex justify-between items-start">
            <div class="min-w-0">
                <h4 class="font-bold text-sm text-ink truncate">${escapeHtml(l.title)}</h4>
                <p class="text-xs text-mute mt-1">${l.course}-${l.semester}</p>
            </div>
            <button onclick="deleteLecture(${l.id})" class="text-blush-500 ml-2"><i class="fas fa-trash text-sm"></i></button>
        </div>
    `).join('');
}

async function deleteLecture(id) {
    if (!confirm('Удалить?')) return;
    await api(`/api/teacher/lectures/${id}`, { method: 'DELETE' });
    loadTeacherLectures();
}

async function loadTeacherActivities() {
    const { ok, data } = await api('/api/activities');
    const container = document.getElementById('teacherActivitiesList');
    if (!container) return;
    if (!ok || !data.length) { container.innerHTML = '<p class="text-mute text-sm">Пусто.</p>'; return; }

    // Группируем по группам (course-semester)
    const groups = {};
    for (const a of data) {
        const key = `${a.course}-${a.semester}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(a);
    }

    const typeLabels = { quiz: 'Квиз', cipher: 'Шифр', game: 'Своя игра', custom: 'Задача' };
    const typeOrder = { custom: 1, cipher: 2, quiz: 3, game: 4 };

    let html = '';
    for (const [group, items] of Object.entries(groups)) {
        html += `<div class="mb-6 bg-sand-50 border border-sand-200 rounded-lg p-4"><h4 class="font-bold text-ink mb-3 text-lg">Группа ${group.replace('-', '.')}</h4>`;
        
        // Сортируем по типам
        items.sort((a, b) => (typeOrder[a.type] || 99) - (typeOrder[b.type] || 99));

        for (const a of items) {
            html += `
                <div class="flex justify-between items-start py-2 border-b border-sand-200 last:border-0">
                    <div class="min-w-0">
                        <p class="font-medium text-sm text-ink truncate">${escapeHtml(a.title)}</p>
                        <p class="text-xs text-mute">${typeLabels[a.type] || a.type}</p>
                    </div>
                    <button onclick="deleteActivity(${a.id})" class="text-blush-500 ml-2 p-1 hover:bg-blush-100 rounded transition"><i class="fas fa-trash text-xs"></i></button>
                </div>
            `;
        }
        html += `</div>`;
    }
    container.innerHTML = html;
}

async function deleteActivity(id) {
    if (!confirm('Удалить?')) return;
    await api(`/api/teacher/activities/${id}`, { method: 'DELETE' });
    loadTeacherActivities();
}

// ============ ОБРАБОТЧИКИ ============
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const { ok, data } = await api('/api/login', { method: 'POST', body: JSON.stringify({ username, password, role: state.loginRole }) });
    if (ok) {
        state.isAuthenticated = true; state.role = state.loginRole;
        state.currentUser = data.username; state.userId = data.userId;
        if (state.role === 'student') {
            state.userMeta = { course: data.course, semester: data.semester, group: data.group };
            navigate('materials');
        } else navigate('teacher');
    } else {
        const err = document.getElementById('loginError');
        err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden');
    }
}

function updateSemesterOptions() {
    const course = document.getElementById('registerCourse')?.value;
    const sem = document.getElementById('registerSemester');
    if (!sem) return;
    if (course === '3') sem.innerHTML = '<option value="1">1 семестр</option><option value="2">2 семестр</option>';
    else if (course === '4') sem.innerHTML = '<option value="1">1 семестр</option>';
    else sem.innerHTML = '<option value="">Сначала курс</option>';
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('registerUsername').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPwd = document.getElementById('registerConfirmPassword').value;
    const course = document.getElementById('registerCourse').value;
    const semester = document.getElementById('registerSemester').value;
    const err = document.getElementById('registerError');
    if (password !== confirmPwd) { err.textContent = 'Пароли не совпадают'; err.classList.remove('hidden'); return; }
    if (!course || !semester) { err.textContent = 'Выберите курс и семестр'; err.classList.remove('hidden'); return; }
    const { ok, data } = await api('/api/register', { method: 'POST', body: JSON.stringify({ username, password, course: Number(course), semester: Number(semester) }) });
    if (ok) { alert('Готово! Войдите.'); navigate('login'); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const err = document.getElementById('changePassError');
    const succ = document.getElementById('changePassSuccess');
    err.classList.add('hidden'); succ.classList.add('hidden');
    const { ok, data } = await api('/api/profile/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    if (ok) { succ.textContent = 'Пароль изменён'; succ.classList.remove('hidden'); document.getElementById('changePasswordForm').reset(); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleTeacherPasswordChange(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('teacherCurrentPassword').value;
    const newPassword = document.getElementById('teacherNewPassword').value;
    const err = document.getElementById('teacherPassError');
    const succ = document.getElementById('teacherPassSuccess');
    err.classList.add('hidden'); succ.classList.add('hidden');
    const { ok, data } = await api('/api/teacher/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    if (ok) { succ.textContent = 'Пароль изменён'; succ.classList.remove('hidden'); document.getElementById('teacherPasswordForm').reset(); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleAddLecture(e) {
    e.preventDefault();
    const course = Number(document.getElementById('lecCourse').value);
    const semester = Number(document.getElementById('lecSemester').value);
    const title = document.getElementById('lecTitle').value;
    const content = document.getElementById('lecContent').value;
    await api('/api/teacher/lectures', { method: 'POST', body: JSON.stringify({ course, semester, title, content }) });
    document.getElementById('addLectureForm').reset();
    loadTeacherLectures();
}

async function handleAddActivity(e) {
    e.preventDefault();
    const course = Number(document.getElementById('actCourse').value);
    const semester = Number(document.getElementById('actSemester').value);
    const type = document.getElementById('actType').value;
    const title = document.getElementById('actTitle').value;
    const description = document.getElementById('actDesc').value;
    await api('/api/teacher/activities', { method: 'POST', body: JSON.stringify({ course, semester, type, title, description }) });
    document.getElementById('addActivityForm').reset();
    loadTeacherActivities();
}

function switchLoginRole(role) { state.loginRole = role; renderApp(); }
function logout() {
    fetch('/api/logout', { method: 'POST' });
    state = { currentPage: 'login', teacherTab: 'students', loginRole: 'student', isAuthenticated: false, role: null, currentUser: null, userId: null, userMeta: null };
    navigate('login');
}

// ============ НАВИГАЦИЯ ============
function navigate(page) {
    if (state.isAuthenticated) {
        if (state.role === 'student' && !['profile', 'materials'].includes(page)) page = 'materials';
        if (state.role === 'teacher' && page !== 'teacher') page = 'teacher';
    } else {
        if (!['login', 'register'].includes(page)) page = 'login';
    }
    window.history.pushState({ page }, '', `#${page}`);
    state.currentPage = page;
    renderApp();
}

function renderApp() {
    const app = document.getElementById('app');
    let content = '';
    switch (state.currentPage) {
        case 'login': content = renderLoginPage(); break;
        case 'register': content = renderRegisterPage(); break;
        case 'profile': content = renderProfilePage(); break;
        case 'materials': content = renderMaterialsPage(); break;
        case 'teacher': content = renderTeacherDashboard(); break;
        default: content = renderLoginPage();
    }
    app.innerHTML = renderHeader() + content;

    // Привязки
    if (document.getElementById('loginForm')) document.getElementById('loginForm').addEventListener('submit', handleLogin);
    if (document.getElementById('registerForm')) {
        document.getElementById('registerForm').addEventListener('submit', handleRegister);
        document.getElementById('registerCourse').addEventListener('change', updateSemesterOptions);
    }
    if (document.getElementById('changePasswordForm')) document.getElementById('changePasswordForm').addEventListener('submit', handleChangePassword);
    if (document.getElementById('teacherPasswordForm')) document.getElementById('teacherPasswordForm').addEventListener('submit', handleTeacherPasswordChange);
    if (document.getElementById('addLectureForm')) document.getElementById('addLectureForm').addEventListener('submit', handleAddLecture);
    if (document.getElementById('addActivityForm')) document.getElementById('addActivityForm').addEventListener('submit', handleAddActivity);

    // Загрузка данных
    if (state.currentPage === 'teacher' && state.isAuthenticated) {
        if (state.teacherTab === 'students') { loadStats(); loadStudents(); }
        if (state.teacherTab === 'materials') { loadTeacherLectures(); loadTeacherActivities(); }
    }
    if (state.currentPage === 'materials') {
        loadLectures();
        loadActivities();
    }
}

async function checkAuth() {
    try {
        let r = await fetch('/api/profile');
        if (r.ok) {
            const data = await r.json();
            state.role = 'student'; state.currentUser = data.username; state.userId = data.id;
            state.userMeta = { course: data.course, semester: data.semester, group: data.group_label };
            return true;
        }
        r = await fetch('/api/teacher/profile');
        if (r.ok) {
            const data = await r.json();
            state.role = 'teacher'; state.currentUser = data.username; state.userId = data.id;
            return true;
        }
    } catch (e) {}
    return false;
}

window.onload = async function () {
    const isAuth = await checkAuth();
    window.onpopstate = (e) => { if (e.state) { state.currentPage = e.state.page; renderApp(); } };
    if (isAuth) navigate(state.role === 'teacher' ? 'teacher' : 'materials');
    else navigate('login');
};