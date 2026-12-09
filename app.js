// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',
    loginRole: 'student',   // активная вкладка на логине
    isAuthenticated: false,
    role: null,             // 'student' | 'teacher'
    currentUser: null,
    userId: null,
    userMeta: null          // student: { course, semester, group }
};

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Функция для правильного отображения времени (из UTC в местное)
function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
        // SQLite возвращает "YYYY-MM-DD HH:MM:SS" (UTC). 
        // Заменяем пробел на T и добавляем Z, чтобы браузер понял, что это UTC
        const isoStr = dateStr.replace(' ', 'T') + 'Z';
        const d = new Date(isoStr);
        return d.toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    } catch (e) {
        return dateStr;
    }
}

async function api(path, opts = {}) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
    let data = null;
    try { data = await res.json(); } catch {}
    return { ok: res.ok, data: data || {}, status: res.status };
}

// ============ API ============
async function register(username, password, course, semester) {
    try {
        const { ok, data } = await api('/api/register', {
            method: 'POST',
            body: JSON.stringify({ username, password, course, semester })
        });
        return { success: ok, data, error: !ok ? (data.message || 'Ошибка регистрации') : null };
    } catch { return { success: false, error: 'Ошибка сети' }; }
}

async function login(username, password, role) {
    try {
        const { ok, data } = await api('/api/login', {
            method: 'POST',
            body: JSON.stringify({ username, password, role })
        });
        return { success: ok, data, error: !ok ? (data.message || 'Ошибка входа') : null };
    } catch { return { success: false, error: 'Ошибка сети' }; }
}

// ============ ШАПКА ============
function renderHeader() {
    if (!state.isAuthenticated) return '';
    const homePage = state.role === 'teacher' ? 'teacher' : 'profile';
    const roleLabel = state.role === 'teacher' ? 'Преподаватель' : 'Студент';
    return `
        <header class="sticky top-0 z-50 bg-sand-50/90 backdrop-blur-md border-b border-sand-300">
            <div class="w-full px-4 xl:px-6 2xl:px-8 py-3">
                <div class="flex items-center justify-between gap-4">
                    <button onclick="navigate('${homePage}')" class="flex items-center gap-2 group">
                        <div class="w-9 h-9 rounded-lg bg-peach-400 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                            <i class="fas fa-shield-alt text-white text-sm"></i>
                        </div>
                        <div class="text-left hidden sm:block">
                            <div class="font-extrabold text-ink leading-tight">Новый<span class="text-peach-500">Сайт</span></div>
                            <div class="text-[10px] uppercase tracking-wider text-mute font-semibold">${roleLabel}</div>
                        </div>
                    </button>
                    <div class="flex items-center gap-2">
                        <span class="hidden md:inline text-sm text-mute">${escapeHtml(state.currentUser || '')}</span>
                        <button onclick="logout()" class="px-3 py-2 text-sm font-medium text-blush-500 hover:bg-blush-50 rounded-lg transition" title="Выйти">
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
                                <p class="text-mute text-xs">Учётная запись преподавателя создаётся администратором при запуске сервера.</p>
                            </div>
                        `}
                    </form>
                </div>
            </div>
        </div>
    `;
}

// ============ РЕГИСТРАЦИЯ (студент) ============
function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-mint-100 rounded-2xl mb-4 mx-auto"><i class="fas fa-user-plus text-mint-600 text-2xl"></i></div>
                        <h1 class="text-2xl font-bold mb-2 text-ink">Регистрация студента</h1>
                        <p class="text-mute text-sm">Создание аккаунта</p>
                    </div>
                    <form id="registerForm" class="space-y-4">
                        <div id="registerError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="registerUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="username" autocomplete="username" required />
                                <i class="fas fa-user-tag absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Курс</label>
                                <select id="registerCourse" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink" required>
                                    <option value="">Выберите</option>
                                    <option value="3">3 курс</option>
                                    <option value="4">4 курс</option>
                                </select>
                            </div>
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Семестр</label>
                                <select id="registerSemester" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink" required>
                                    <option value="">Выберите курс</option>
                                </select>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="registerPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="минимум 6 символов" autocomplete="new-password" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Подтверждение пароля</label>
                            <div class="relative">
                                <input type="password" id="registerConfirmPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="повторите пароль" autocomplete="new-password" required />
                                <i class="fas fa-redo absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 btn-primary flex items-center justify-center gap-2"><i class="fas fa-user-plus"></i><span>Создать аккаунт</span></button>
                        <div class="text-center pt-2 border-t border-sand-200">
                            <p class="text-mute text-sm">Уже есть аккаунт? <a href="#" onclick="navigate('login')" class="text-peach-600 font-medium hover:text-peach-700">Войдите</a></p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

// ============ ПРОФИЛЬ СТУДЕНТА ============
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
                                <input type="password" id="currentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none transition text-ink" autocomplete="current-password" required />
                            </div>
                            <div class="space-y-1">
                                <label class="block text-sm font-medium text-ink">Новый пароль</label>
                                <input type="password" id="newPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none transition text-ink" autocomplete="new-password" required />
                            </div>
                            <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500 transition font-medium">Обновить пароль</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ============ ПАНЕЛЬ ПРЕПОДАВАТЕЛЯ ============
function renderTeacherDashboard() {
    return `
        <div class="w-full px-4 xl:px-6 2xl:px-8 py-8 fade-in">
            <div class="w-full max-w-6xl mx-auto">
                <div class="mb-8">
                    <h1 class="text-3xl font-bold mb-1 text-ink">Панель преподавателя</h1>
                    <p class="text-mute">Управление студентами и группами</p>
                </div>

                <div id="teacherStats" class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"></div>

                <div class="cyber-card p-6 mb-6">
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <h2 class="text-lg font-bold text-ink"><i class="fas fa-users text-peach-500 mr-2"></i>Студенты</h2>
                        <div class="flex flex-wrap gap-2">
                            <button onclick="loadStudents()" class="btn-ghost text-sm py-2 px-3"><i class="fas fa-sync-alt mr-1"></i>Обновить</button>
                            <button onclick="cleanupAll()" class="text-sm py-2 px-3 rounded-lg bg-blush-500 text-white hover:bg-blush-600 transition"><i class="fas fa-trash mr-1"></i>Удалить всех студентов</button>
                        </div>
                    </div>
                    <div id="studentsList" class="space-y-4">
                        <p class="text-mute text-sm">Загрузка...</p>
                    </div>
                </div>

                <div class="cyber-card p-6 max-w-lg">
                    <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                    <form id="teacherPasswordForm" class="space-y-4">
                        <div id="teacherPassError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div id="teacherPassSuccess" class="hidden bg-mint-50 border border-mint-200 text-mint-600 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-1">
                            <label class="block text-sm font-medium text-ink">Текущий пароль</label>
                            <input type="password" id="teacherCurrentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none" required />
                        </div>
                        <div class="space-y-1">
                            <label class="block text-sm font-medium text-ink">Новый пароль</label>
                            <input type="password" id="teacherNewPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none" required />
                        </div>
                        <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500 transition font-medium">Обновить пароль</button>
                    </form>
                </div>
            </div>
        </div>
    `;
}

async function loadStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const container = document.getElementById('teacherStats');
    if (!container) return;
    const groups = data.groups || [];
    const total = data.total || 0;
    const cards = [
        `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">Всего</div><div class="text-2xl font-bold text-ink">${total}</div></div>`,
        ...groups.map(g => `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">${escapeHtml(g.group_label)}</div><div class="text-2xl font-bold text-ink">${g.count}</div></div>`)
    ];
    container.innerHTML = cards.join('');
}

async function loadStudents() {
    const { ok, data } = await api('/api/teacher/students');
    if (!ok) return;
    renderStudentsList(data.students || []);
}

function renderStudentsList(students) {
    const container = document.getElementById('studentsList');
    if (!container) return;
    if (!students.length) {
        container.innerHTML = `<p class="text-mute text-sm">Студентов пока нет</p>`;
        return;
    }
    const groups = {};
    for (const s of students) {
        (groups[s.group_label] = groups[s.group_label] || []).push(s);
    }
    container.innerHTML = Object.entries(groups).map(([group, list]) => `
        <div class="border border-sand-200 rounded-lg p-4 bg-sand-50">
            <div class="flex justify-between items-center mb-3 flex-wrap gap-2">
                <h3 class="font-bold text-ink">Группа ${escapeHtml(group)} <span class="text-mute font-normal">(${list.length})</span></h3>
                <button onclick="cleanupGroup('${group}')" class="text-sm text-blush-500 hover:text-blush-600 font-medium"><i class="fas fa-trash mr-1"></i>Удалить группу</button>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-sm">
                    <thead>
                        <tr class="text-left text-mute border-b border-sand-200">
                            <th class="py-2 pr-3">ID</th>
                            <th class="py-2 pr-3">Логин</th>
                            <th class="py-2 pr-3">Дата регистрации</th>
                            <th class="py-2"></th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.map(s => `
                            <tr class="border-b border-sand-200 last:border-0">
                                <td class="py-2 pr-3 text-mute">${s.id}</td>
                                <td class="py-2 pr-3 font-medium text-ink">${escapeHtml(s.username)}</td>
                                <!-- Используем функцию formatDate для правильного времени -->
                                <td class="py-2 pr-3 text-mute">${escapeHtml(formatDate(s.registration_date))}</td>
                                <td class="py-2 text-right"><button onclick="deleteStudent(${s.id})" class="text-blush-500 hover:text-blush-600"><i class="fas fa-times"></i></button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `).join('');
}

async function deleteStudent(id) {
    if (!confirm('Удалить этого студента?')) return;
    const { ok, data } = await api(`/api/teacher/students/${id}`, { method: 'DELETE' });
    if (ok) { loadStudents(); loadStats(); }
    else alert(data.message || 'Ошибка удаления');
}

async function cleanupGroup(group) {
    if (!confirm(`Удалить всех студентов группы ${group}? Это действие необратимо.`)) return;
    if (!confirm(`Точно удалить группу ${group}? Это последнее подтверждение.`)) return;
    const { ok, data } = await api('/api/teacher/students/cleanup', {
        method: 'POST',
        body: JSON.stringify({ group, confirm: 'DELETE' })
    });
    if (ok) { loadStudents(); loadStats(); }
    else alert(data.message || 'Ошибка');
}

async function cleanupAll() {
    if (!confirm('Удалить ВСЕХ студентов? Это действие необратимо.')) return;
    if (!confirm('Это последнее подтверждение. Продолжить?')) return;
    const { ok, data } = await api('/api/teacher/students/cleanup', {
        method: 'POST',
        body: JSON.stringify({ confirm: 'DELETE' })
    });
    if (ok) { loadStudents(); loadStats(); }
    else alert(data.message || 'Ошибка');
}

// ============ ОБРАБОТЧИКИ ============
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const result = await login(username, password, state.loginRole);
    const errorDiv = document.getElementById('loginError');
    if (result.success) {
        state.isAuthenticated = true;
        state.role = state.loginRole;
        state.currentUser = result.data.username;
        state.userId = result.data.userId;
        if (state.role === 'student') {
            state.userMeta = { course: result.data.course, semester: result.data.semester, group: result.data.group };
            navigate('profile');
        } else {
            state.userMeta = null;
            navigate('teacher');
        }
    } else {
        errorDiv.textContent = result.error || 'Ошибка входа';
        errorDiv.classList.remove('hidden');
    }
}

function updateSemesterOptions() {
    const course = document.getElementById('registerCourse')?.value;
    const sem = document.getElementById('registerSemester');
    if (!sem) return;
    if (course === '3') {
        sem.innerHTML = '<option value="">Выберите</option><option value="1">1 семестр</option><option value="2">2 семестр</option>';
    } else if (course === '4') {
        sem.innerHTML = '<option value="">Выберите</option><option value="1">1 семестр</option>';
    } else {
        sem.innerHTML = '<option value="">Выберите курс</option>';
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('registerUsername').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPwd = document.getElementById('registerConfirmPassword').value;
    const course = document.getElementById('registerCourse').value;
    const semester = document.getElementById('registerSemester').value;
    const errorDiv = document.getElementById('registerError');
    errorDiv.classList.add('hidden');

    if (!course || semester === '') {
        errorDiv.textContent = 'Выберите курс и семестр'; errorDiv.classList.remove('hidden'); return;
    }
    if (password !== confirmPwd) {
        errorDiv.textContent = 'Пароли не совпадают'; errorDiv.classList.remove('hidden'); return;
    }
    if (password.length < 6) {
        errorDiv.textContent = 'Пароль должен содержать минимум 6 символов'; errorDiv.classList.remove('hidden'); return;
    }

    const result = await register(username, password, Number(course), Number(semester));
    if (result.success) {
        alert('Регистрация успешна! Теперь войдите в систему.');
        navigate('login');
    } else {
        errorDiv.textContent = result.error || 'Ошибка регистрации';
        errorDiv.classList.remove('hidden');
    }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const errorDiv = document.getElementById('changePassError');
    const successDiv = document.getElementById('changePassSuccess');
    errorDiv.classList.add('hidden'); successDiv.classList.add('hidden');
    const { ok, data } = await api('/api/profile/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
    });
    if (ok) {
        successDiv.textContent = data.message || 'Пароль изменён';
        successDiv.classList.remove('hidden');
        document.getElementById('changePasswordForm').reset();
    } else {
        errorDiv.textContent = data.message || 'Ошибка';
        errorDiv.classList.remove('hidden');
    }
}

async function handleTeacherPasswordChange(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('teacherCurrentPassword').value;
    const newPassword = document.getElementById('teacherNewPassword').value;
    const errorDiv = document.getElementById('teacherPassError');
    const successDiv = document.getElementById('teacherPassSuccess');
    errorDiv.classList.add('hidden'); successDiv.classList.add('hidden');
    const { ok, data } = await api('/api/teacher/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
    });
    if (ok) {
        successDiv.textContent = data.message || 'Пароль изменён';
        successDiv.classList.remove('hidden');
        document.getElementById('teacherPasswordForm').reset();
    } else {
        errorDiv.textContent = data.message || 'Ошибка';
        errorDiv.classList.remove('hidden');
    }
}

function switchLoginRole(role) {
    state.loginRole = role;
    renderApp();
}

function logout() {
    fetch('/api/logout', { method: 'POST' }).catch(() => {});
    state.isAuthenticated = false;
    state.role = null;
    state.currentUser = null;
    state.userId = null;
    state.userMeta = null;
    navigate('login');
}

// ============ НАВИГАЦИЯ ============
function navigate(page) {
    if (state.isAuthenticated) {
        if (state.role === 'student' && page !== 'profile') page = 'profile';
        if (state.role === 'teacher' && page !== 'teacher') page = 'teacher';
    } else {
        if (!['login', 'register'].includes(page)) page = 'login';
    }
    window.history.pushState({ page }, '', `#${page}`);
    state.currentPage = page;
    renderApp();
}

// ============ РЕНДЕР ============
function renderApp() {
    const app = document.getElementById('app');
    let content = '';
    switch (state.currentPage) {
        case 'login': content = renderLoginPage(); break;
        case 'register': content = renderRegisterPage(); break;
        case 'profile': content = renderProfilePage(); break;
        case 'teacher': content = renderTeacherDashboard(); break;
        default: content = renderLoginPage();
    }
    app.innerHTML = renderHeader() + content;

    // Привязка обработчиков
    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);

    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
        const courseSelect = document.getElementById('registerCourse');
        if (courseSelect) courseSelect.addEventListener('change', updateSemesterOptions);
    }

    const passForm = document.getElementById('changePasswordForm');
    if (passForm) passForm.addEventListener('submit', handleChangePassword);

    const teacherPassForm = document.getElementById('teacherPasswordForm');
    if (teacherPassForm) teacherPassForm.addEventListener('submit', handleTeacherPasswordChange);

    if (state.currentPage === 'teacher' && state.isAuthenticated) {
        loadStats();
        loadStudents();
    }
}

// ============ ПРОВЕРКА СЕССИИ ============
async function checkAuth() {
    try {
        // Пробуем студента
        const r1 = await fetch('/api/profile');
        if (r1.ok) {
            const data = await r1.json();
            state.role = 'student';
            state.currentUser = data.username;
            state.userId = data.id;
            state.userMeta = { course: data.course, semester: data.semester, group: data.group_label };
            return true;
        }
        // Пробуем преподавателя
        const r2 = await fetch('/api/teacher/profile');
        if (r2.ok) {
            const data = await r2.json();
            state.role = 'teacher';
            state.currentUser = data.username;
            state.userId = data.id;
            return true;
        }
    } catch (e) { console.log('Нет активной сессии'); }
    return false;
}

window.onload = async function () {
    const isAuth = await checkAuth();
    window.onpopstate = function (event) {
        if (event.state) {
            state.currentPage = event.state.page;
            renderApp();
        }
    };
    if (isAuth) {
        navigate(state.role === 'teacher' ? 'teacher' : 'profile');
    } else {
        navigate('login');
    }
};