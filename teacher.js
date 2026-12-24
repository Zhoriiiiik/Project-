// ============ ПРЕПОДАВАТЕЛЬ: МАТЕРИАЛЫ ============
let _teacherMaterialsSearch = '';
let _teacherMaterialsFilter = 'all';
// 🔧 NEW: состояние редактирования сценариев
let _editingScenarioId = null;
let _teacherScenarios = [];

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

    const filterBtn = (type, icon, label) => `
        <button onclick="setTeacherMaterialsFilter('${type}')"
                data-filter="${type}"
                class="tab-btn teacher-materials-filter-tab ${_teacherMaterialsFilter === type ? 'active' : ''}">
            <i class="fas ${icon}"></i> ${label}
        </button>
    `;

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-book"></i></div>
                <div class="page-header-text grow">
                    <h1>Учебные материалы</h1>
                    <p>Лекции и активности по группам</p>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <button onclick="openPrepPlanModal()" class="btn btn-secondary">
                        <i class="fas fa-list-check"></i> План к паре
                    </button>
                    <button onclick="openScenarioModal()" class="btn btn-secondary">
                        <i class="fas fa-calendar-check"></i> Сценарий занятия
                    </button>
                    <button onclick="openScenariosListModal()" class="btn btn-secondary">
                        <i class="fas fa-list"></i> Список сценариев
                    </button>
                    <button onclick="openAddLectureModal()" class="btn btn-secondary">
                        <i class="fas fa-book"></i> Добавить лекцию
                    </button>
                    <button onclick="openAddActivityModal()" class="btn btn-primary">
                        <i class="fas fa-plus"></i> Добавить активность
                    </button>
                </div>
            </div>

            <div class="flex gap-2 mb-6 flex-wrap">${tabsHtml}</div>

            <div class="flex gap-3 mb-4 flex-wrap items-center">
                <input type="text" id="teacherMaterialsSearch" class="form-input"
                       placeholder="Поиск по названию..." style="max-width: 320px;"
                       value="${escapeHtml(_teacherMaterialsSearch)}"
                       oninput="setTeacherMaterialsSearch(this.value)" />
                <div class="flex gap-2 flex-wrap">
                    ${filterBtn('all', 'fa-th-large', 'Все')}
                    ${filterBtn('lectures', 'fa-book', 'Лекции')}
                    ${filterBtn('custom', 'fa-pen-fancy', 'Задачи')}
                    ${filterBtn('test', 'fa-square-check', 'Тесты')}
                    ${filterBtn('quiz', 'fa-question', 'Квизы')}
                    ${filterBtn('cipher', 'fa-key', 'Шифры')}
                    ${filterBtn('game', 'fa-dice', 'Своя игра')}
                </div>
            </div>

            <div id="teacherMaterialsContent" class="space-y-6">
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    <div class="panel">
                        <div class="panel-body">
                            <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                            <div class="skeleton skeleton-line mt-4" style="width:80%;"></div>
                        </div>
                    </div>
                    <div class="panel">
                        <div class="panel-body">
                            <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                            <div class="skeleton skeleton-line mt-4" style="width:80%;"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function setTeacherGroup(group) {
    state.teacherGroupFilter = group;
    state.journalGroup = group;
    document.querySelectorAll('.teacher-group-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    // 🔧 NEW: подтягиваем сценарии новой группы и перерисовываем
    loadTeacherScenarios(group).then(() => renderTeacherMaterialsContent());
}

function setTeacherMaterialsSearch(val) {
    _teacherMaterialsSearch = val || '';
    renderTeacherMaterialsContent();
}

function setTeacherMaterialsFilter(type) {
    _teacherMaterialsFilter = type;
    document.querySelectorAll('.teacher-materials-filter-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === type);
    });
    renderTeacherMaterialsContent();
}

// Natural sort для заголовков вида "Тест: 10. ..." — числа сравниваются как числа
function naturalTitleSort(a, b) {
    return String(a.title || '').localeCompare(String(b.title || ''), 'ru', {
        numeric: true,
        sensitivity: 'base'
    });
}

// 🔧 NEW: загрузка сценариев для группы преподавателя (для inline-секции)
async function loadTeacherScenarios(group) {
    try {
        const res = await api(`/api/teacher/scenarios?group=${encodeURIComponent(group)}`);
        _teacherScenarios = res.ok ? (res.data.scenarios || []) : [];
    } catch (e) {
        _teacherScenarios = [];
    }
}

// ---- Модалка «Добавить лекцию» ----
function openAddLectureModal() {
    document.getElementById('addLectureModal')?.remove();
    _selectedLecFileData = null;
    _selectedLecFileName = null;
    _selectedLecFileType = null;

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
                                <label class="form-label" style="margin:0;">Файл из папки lectures</label>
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

                        <div class="text-center text-xs text-mute">— или загрузить с компьютера —</div>

                        <div class="rounded-2xl p-4 text-center cursor-pointer relative"
                             style="border:2px dashed var(--line-strong); background: var(--cream-50);">
                            <input type="file" id="lecFile"
                                   class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                   onchange="handleLecFileSelect(this)" />
                            <i class="fas fa-cloud-upload-alt text-2xl text-mute mb-1"></i>
                            <div class="text-xs text-mute" id="lecFileNameDisplay">
                                Нажмите, чтобы прикрепить файл с компьютера (любой формат)
                            </div>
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
    // П.9: предзаполнение группы — отмечаем чекбокс текущей активной группы
    const activeGroup = state.teacherGroupFilter || '3-1';
    document.querySelectorAll('.lec-group-cb').forEach(cb => {
        if (cb.value === activeGroup) cb.checked = true;
    });
    bindForms();
    loadLectureFilesForSelect('lecFileName', '');
    setTimeout(() => document.getElementById('lecTitle')?.focus(), 50);
}

function closeAddLectureModal() {
    document.getElementById('addLectureModal')?.remove();
    _selectedLecFileData = null;
    _selectedLecFileName = null;
    _selectedLecFileType = null;
}

async function handleLecFileSelect(input) {
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    if (file.size > 50 * 1024 * 1024) {
        alert('Файл слишком большой (макс 50 МБ)');
        input.value = '';
        return;
    }
    _selectedLecFileName = file.name;
    _selectedLecFileType = file.type || 'application/octet-stream';
    _selectedLecFileData = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(file);
    });
    const disp = document.getElementById('lecFileNameDisplay');
    if (disp) disp.textContent = `${file.name} (готов к загрузке)`;
}

// ---- Модалка «Добавить активность» ----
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
                                Нажмите, чтобы прикрепить файл с компьютера (любой формат)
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
    // П.9: предзаполнение группы — отмечаем чекбокс текущей активной группы
    const activeGroup = state.teacherGroupFilter || '3-1';
    document.querySelectorAll('.act-group-cb').forEach(cb => {
        if (cb.value === activeGroup) cb.checked = true;
    });
    bindForms();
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

// П.5: открыть «Добавить активность» с предзаполнением из лекции (тип = тест)
function openAddActivityModalFromLecture(id) {
    const lec = _allLectures.find(l => Number(l.id) === Number(id));
    if (!lec) return;

    openAddActivityModal();
    setTimeout(() => {
        const typeSel = document.getElementById('actType');
        if (typeSel) {
            typeSel.value = 'test';
            handleActTypeChange();
        }
        const titleInput = document.getElementById('actTitle');
        if (titleInput) titleInput.value = lec.title || '';
        const descInput = document.getElementById('actDesc');
        if (descInput) descInput.value = lec.content || '';

        // Группа по лекции: course/semester
        const lecGroup = `${lec.course}-${lec.semester}`;
        document.querySelectorAll('.act-group-cb').forEach(cb => {
            cb.checked = cb.value === lecGroup;
        });
    }, 50);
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
        // 🔧 NEW: параллельно тянем сценарии текущей группы
        const group = state.teacherGroupFilter || '3-1';
        const [lecRes, actRes, scenRes] = await Promise.all([
            api('/api/lectures'),
            api('/api/activities'),
            api(`/api/teacher/scenarios?group=${encodeURIComponent(group)}`)
        ]);

        if (lecRes.ok) _allLectures = lecRes.data;
        if (actRes.ok) {
            _allActivities = actRes.data.filter(a => Number(a.is_deleted) !== 1);
        }
        if (scenRes.ok) {
            _teacherScenarios = scenRes.data.scenarios || [];
        }

        if (!lecRes.ok || !actRes.ok) {
            console.error('Не удалось загрузить материалы', {
                lectures: lecRes.status,
                activities: actRes.status,
                scenarios: scenRes.status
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

    let lecs = _allLectures.filter(
        l => Number(l.course) === course && Number(l.semester) === semester
    );

    let acts = _allActivities.filter(
        a => Number(a.course) === course &&
             Number(a.semester) === semester &&
             Number(a.is_deleted) !== 1
    );

    // П.5: поиск по названию
    const q = String(_teacherMaterialsSearch || '').trim().toLowerCase();
    if (q) {
        lecs = lecs.filter(l => String(l.title || '').toLowerCase().includes(q));
        acts = acts.filter(a => String(a.title || '').toLowerCase().includes(q));
    }

    // П.5: фильтр по типу
    const filter = _teacherMaterialsFilter || 'all';
    if (filter === 'lectures') {
        acts = [];
    } else if (filter !== 'all') {
        lecs = [];
        acts = acts.filter(a => a.type === filter);
    }

    // Natural sort: "Тест: 10. ..." идёт после "Тест: 9. ...", а не после "Тест: 1. ..."
    lecs.sort(naturalTitleSort);
    acts.sort(naturalTitleSort);

    const lecsHtml = lecs.length
        ? lecs.map(l => renderTeacherLectureItem(l)).join('')
        : '<p class="text-sm text-mute" style="margin:0;">В этой группе пока нет лекций</p>';

    const actsHtml = acts.length
        ? acts.map(a => renderTeacherActivityItem(a)).join('')
        : '<p class="text-sm text-mute" style="margin:0;">В этой группе пока нет активностей</p>';

    // 🔧 NEW: секция сценариев сверху (как окошко)
    const scenHtml = renderTeacherScenariosSection();

    c.innerHTML = scenHtml + `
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

// 🔧 NEW: секция сценариев занятия для преподавателя (inline, сверху «Материалов»)
function renderTeacherScenariosSection() {
    if (!_teacherScenarios.length) return '';

    const items = _teacherScenarios.map(sc => `
        <div class="prep-step">
            <div class="prep-step-icon"><i class="fas fa-calendar-check" style="color:var(--lav-500);"></i></div>
            <div class="prep-step-main">
                <div class="prep-step-title">Занятие ${escapeHtml(formatLessonDate(sc.date))}</div>
                <div class="prep-step-meta" style="display:flex; gap:10px; flex-wrap:wrap;">
                    <span class="chip">ID ${sc.id}</span>
                    ${sc.xp > 0 ? `<span><i class="fas fa-star" style="color:var(--rose-400);"></i> ${sc.xp} XP</span>` : ''}
                    ${sc.deadline ? `<span><i class="fas fa-hourglass-half"></i> до ${escapeHtml(formatDate(sc.deadline))}</span>` : ''}
                </div>
            </div>
            <div class="flex gap-1 shrink-0">
                <button class="btn-icon" title="Редактировать" onclick="openScenarioModal(${sc.id})">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-icon" title="Удалить" onclick="deleteScenario(${sc.id})">
                    <i class="fas fa-trash" style="color:var(--coral-500);"></i>
                </button>
            </div>
        </div>
    `).join('');

    return `
        <div class="panel" style="border-color:var(--rose-200);">
            <div class="panel-header" style="background: linear-gradient(135deg, var(--rose-50), var(--surface-1));">
                <h2 class="flex items-center gap-3" style="margin:0; font-size:1.15rem;">
                    <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                         style="background: var(--rose-100); color: var(--rose-500);">
                        <i class="fas fa-calendar-check"></i>
                    </div>
                    Сценарии занятий
                </h2>
                <span class="chip">
                    <i class="fas fa-calendar-check" style="color: var(--rose-500);"></i>
                    ${_teacherScenarios.length}
                </span>
            </div>
            <div class="panel-body">
                <div class="space-y-2">${items}</div>
            </div>
        </div>`;
}

function renderTeacherLectureItem(l) {
    const isVisible = Number(l.is_visible) === 1;
    const isPreset = Number(l.is_preset) === 1;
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
                <div class="text-xs text-mute flex items-center gap-2 mt-1 flex-wrap">
                    <span class="chip" style="padding: 2px 8px; font-size: 10px;">
                        ${Number(l.course)}.${Number(l.semester)}
                    </span>
                    ${!isVisible ? '<span class="badge badge-neutral">Скрыто</span>' : ''}
                    ${isPreset ? `
                        <span class="badge badge-lav" title="Задано в presets.js">
                            <i class="fas fa-code"></i> пресет
                        </span>` : ''}
                </div>
            </div>

            <button onclick="openAddActivityModalFromLecture(${l.id})"
                    class="btn-icon" title="Создать тест на основе лекции"
                    style="color:var(--rose-500);">
                <i class="fas fa-square-check"></i>
            </button>

            <button onclick="openLecture(${l.id})"
                    class="btn-icon" title="Просмотреть лекцию">
                <i class="fas fa-book-open"></i>
            </button>

            ${isPreset ? '' : `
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
            `}
        </div>
    `;
}

function renderTeacherActivityItem(a) {
    const isVisible = Number(a.is_visible) === 1;
    const isPreset = Number(a.is_preset) === 1;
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
                    ${isPreset ? `
                        <span class="badge badge-lav" title="Задано в presets.js">
                            <i class="fas fa-code"></i> пресет
                        </span>` : ''}
                </div>
            </div>

            <button onclick="openTeacherActivityView(${a.id})"
                    class="btn-icon" title="Просмотреть задание">
                <i class="fas fa-search"></i>
            </button>

            ${(a.type === 'test' || a.type === 'quiz') ? `
                <button onclick="openQuestionAnalyticsModal(${a.id})"
                        class="btn-icon" title="Разбор ошибок"
                        style="color:var(--lav-500);">
                    <i class="fas fa-chart-bar"></i>
                </button>` : ''}

            ${isPreset ? '' : `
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
            `}
        </div>
    `;
}

// ============ ПРОСМОТР АКТИВНОСТИ ПРЕПОДАВАТЕЛЕМ (П.7, П.12) ============
let _activityViewData = null;
let _activityViewShowAnswers = false;

function _activityViewContentHtml(data) {
    const isTest = data.type === 'test' || data.type === 'quiz';
    const isCustom = data.type === 'custom';

    let fileHtml = '';
    if (data.file_data && data.file_name) {
        fileHtml = `
            <div class="mt-4 p-3 rounded-xl flex items-center justify-between gap-3"
                 style="background:var(--cream-50); border:1px solid var(--line);">
                <div class="font-bold text-sm truncate">
                    <i class="fas fa-paperclip mr-2"></i>${escapeHtml(data.file_name)}
                </div>
                <a href="data:application/octet-stream;base64,${data.file_data}"
                   download="${escapeHtml(data.file_name)}"
                   class="btn btn-secondary btn-sm">
                    <i class="fas fa-download"></i> Скачать
                </a>
            </div>`;
    } else if (data.file_name) {
        fileHtml = `
            <div class="mt-4 p-3 rounded-xl flex items-center justify-between gap-3"
                 style="background:var(--cream-50); border:1px solid var(--line);">
                <div class="font-bold text-sm truncate">
                    <i class="fas fa-paperclip mr-2"></i>${escapeHtml(data.file_name)}
                </div>
                <a href="/tasks/${encodeURIComponent(data.file_name)}"
                   target="_blank"
                   class="btn btn-secondary btn-sm">
                    <i class="fas fa-external-link-alt"></i> Открыть
                </a>
            </div>`;
    }

    const toggleBtnHtml = `
        <button id="activityViewAnswersToggle" type="button"
                onclick="toggleActivityViewAnswers()"
                class="btn btn-secondary btn-sm">
            <i class="fas fa-${_activityViewShowAnswers ? 'eye-slash' : 'eye'}"></i>
            ${_activityViewShowAnswers ? 'Скрыть ответы' : 'Показать ответы'}
        </button>`;

    const answerHtml = isCustom
        ? `<div class="mt-4">
             <div class="flex items-center justify-between gap-2 mb-2">
                 <div class="text-xs uppercase font-bold text-mute">Правильный ответ</div>
                 ${toggleBtnHtml}
             </div>
             <div class="p-3 rounded-xl"
                  style="background:var(--mint-50); border:1px solid var(--mint-200); ${_activityViewShowAnswers ? '' : 'display:none;'}">
                 <div class="font-bold text-ink">${escapeHtml(data.correct_answer || '—')}</div>
             </div>
           </div>`
        : '';

    let questionsHtml = '';
    if (isTest && Array.isArray(data.questions) && data.questions.length) {
        const headerToggle = isCustom ? '' : `
            <div class="flex items-center justify-between gap-2 mb-2">
                <div class="text-xs font-bold uppercase tracking-wider text-mute">Вопросы (${data.questions.length})</div>
                ${toggleBtnHtml}
            </div>`;

        questionsHtml = `
            <div class="mt-6 space-y-3">
                ${headerToggle}
                ${data.questions.map((q, i) => {
                    const isText = (q.question_type || 'choice') === 'text';
                    let body = '';
                    if (isText) {
                        body = `
                            <div class="mt-2 text-sm" style="${_activityViewShowAnswers ? '' : 'display:none;'}">
                                Правильный ответ: <span class="badge badge-mint">${escapeHtml(q.correct_text || '—')}</span>
                            </div>`;
                    } else {
                        body = `
                            <div class="mt-2 space-y-1">
                                ${(q.options || []).map((opt, idx) => {
                                    const isRight = Number(q.correct_option) === idx;
                                    const showRight = isRight && _activityViewShowAnswers;
                                    return `
                                        <div class="p-2 rounded-lg text-sm flex items-center gap-2"
                                             style="background:${showRight ? 'var(--mint-50)' : 'var(--cream-50)'};
                                                    border:1px solid ${showRight ? 'var(--mint-300)' : 'var(--line)'};">
                                            <span>${showRight ? '✅' : '○'}</span>
                                            <span>${escapeHtml(opt)}</span>
                                        </div>`;
                                }).join('')}
                            </div>`;
                    }
                    return `
                        <div class="p-4 rounded-xl" style="background:var(--surface-1); border:1px solid var(--line);">
                            <div class="font-bold text-ink">#${i + 1}. ${escapeHtml(q.question_text || q.text)}</div>
                            ${body}
                        </div>`;
                }).join('')}
            </div>`;
    }

    return `
        <div class="text-ink whitespace-pre-wrap leading-relaxed" style="font-size: 1rem;">
            ${escapeHtml(data.description || 'Без описания')}
        </div>
        ${fileHtml}
        ${answerHtml}
        ${questionsHtml}
    `;
}

function toggleActivityViewAnswers() {
    _activityViewShowAnswers = !_activityViewShowAnswers;
    const contentEl = document.getElementById('teacherActivityViewContent');
    if (contentEl && _activityViewData) {
        contentEl.innerHTML = _activityViewContentHtml(_activityViewData);
    }
}

async function openTeacherActivityView(id) {
    document.getElementById('teacherActivityViewModal')?.remove();
    const { ok, data } = await api(`/api/teacher/activities/${id}`);
    if (!ok) {
        alert('Не удалось загрузить задание');
        return;
    }

    _activityViewData = data;
    _activityViewShowAnswers = false;

    const cfg = TYPE_CONFIG[data.type] || TYPE_CONFIG.custom;

    const modal = document.createElement('div');
    modal.id = 'teacherActivityViewModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 720px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas ${cfg.icon}"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 class="truncate" style="margin:0;">${escapeHtml(data.title)}</h2>
                            <div class="text-xs text-mute">${cfg.label} · ${data.xp || 10} XP · Группа ${Number(data.course)}.${Number(data.semester)}</div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('teacherActivityViewModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div id="teacherActivityViewContent">
                        ${_activityViewContentHtml(data)}
                    </div>
                    <div class="mt-6">
                        <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3"
                            style="display:flex; align-items:center; gap:6px;">
                            <i class="fas fa-user-check"></i> Решения студентов
                        </h3>
                        <div id="activityViewSolutions">
                            <div class="skeleton skeleton-line" style="width:60%;"></div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary"
                            onclick="document.getElementById('teacherActivityViewModal').remove()">
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    loadActivityViewSolutions(data.id);
}

async function loadActivityViewSolutions(activityId) {
    const container = document.getElementById('activityViewSolutions');
    if (!container) return;

    let allSubs = _submissions;
    if (!allSubs.length) {
        const res = await api('/api/teacher/submissions');
        if (res.ok) {
            allSubs = Array.isArray(res.data) ? res.data : (Array.isArray(res.data.submissions) ? res.data.submissions : []);
        }
    }

    const activitySubs = allSubs.filter(s => Number(s.activity_id) === Number(activityId));

    if (!activitySubs.length) {
        container.innerHTML = '<div class="text-xs text-mute">Пока никто не сдавал это задание</div>';
        return;
    }

    container.innerHTML = activitySubs.map(s => {
        const checked = Number(s.checked) || 0;
        let verdict;
        if (checked === 1) verdict = '<span class="badge badge-mint">Верно</span>';
        else if (checked === 2) verdict = '<span class="badge badge-coral">Неверно</span>';
        else if (checked === 3) verdict = '<span class="badge badge-warn">На доработке</span>';
        else verdict = '<span class="badge badge-neutral">На проверке</span>';

        const photosHtml = Array.isArray(s.photos) && s.photos.length
            ? s.photos.map(p => `
                <img src="data:image/jpeg;base64,${p.photo_data}"
                     class="photo-thumb"
                     style="width:60px; height:60px;"
                     onclick="openPhotoModal(this.src)" />`).join('')
            : (s.photo_data
                ? `<img src="data:image/jpeg;base64,${s.photo_data}"
                        class="photo-thumb"
                        style="width:60px; height:60px;"
                        onclick="openPhotoModal(this.src)" />`
                : '');

        // 🔧 Время первого отправления и время изменения
        const firstStr = s.first_submitted_at || s.completed_at || s.created_at || '';
        const updatedStr = (s.updated_at && s.first_submitted_at && s.updated_at !== s.first_submitted_at)
            ? `<div class="text-xs text-mute mb-1">Изменено: ${escapeHtml(formatDate(s.updated_at))}</div>`
            : '';

        return `
            <div class="p-3 rounded-xl mb-2" style="background:var(--cream-50); border:1px solid var(--line);">
                <div class="flex items-center justify-between gap-2 flex-wrap mb-1">
                    <div class="font-bold text-ink text-sm">${escapeHtml(s.username || s.student_name || 'Студент')}</div>
                    ${verdict}
                </div>
                <div class="text-xs text-mute mb-1">Отправлено: ${escapeHtml(formatDate(firstStr))}</div>
                ${updatedStr}
                ${s.answer_text ? `<div class="text-sm text-ink mb-1"><b>Ответ:</b> ${escapeHtml(s.answer_text)}</div>` : ''}
                ${s.explanation ? `<div class="text-xs text-mute mb-1">${escapeHtml(s.explanation)}</div>` : ''}
                ${photosHtml ? `<div class="flex gap-2 flex-wrap">${photosHtml}</div>` : ''}
            </div>`;
    }).join('');
}

// 🔧 SPEEDUP: оптимистичное переключение видимости (мгновенный UI + откат при ошибке)
async function toggleLectureVisibility(id, newVal) {
    const l = _allLectures.find(x => Number(x.id) === Number(id));
    const oldVal = l ? l.is_visible : null;
    if (l) {
        l.is_visible = newVal ? 1 : 0;
        renderTeacherMaterialsContent();
    }
    const { ok } = await api(`/api/teacher/lectures/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ is_visible: newVal })
    });
    if (!ok) {
        if (l && oldVal !== null) {
            l.is_visible = oldVal;
            renderTeacherMaterialsContent();
        }
        alert('Не удалось изменить видимость');
    }
}

// 🔧 SPEEDUP: оптимистичное переключение видимости активности
async function toggleActivityVisibility(id, newVal) {
    const a = _allActivities.find(x => Number(x.id) === Number(id));
    const oldVal = a ? a.is_visible : null;
    if (a) {
        a.is_visible = newVal ? 1 : 0;
        renderTeacherMaterialsContent();
    }
    const { ok } = await api(`/api/teacher/activities/${id}/visibility`, {
        method: 'PATCH',
        body: JSON.stringify({ is_visible: newVal })
    });
    if (!ok) {
        if (a && oldVal !== null) {
            a.is_visible = oldVal;
            renderTeacherMaterialsContent();
        }
        alert('Не удалось изменить видимость');
    }
}

// 🔧 SPEEDUP: удаление без лишней перезагрузки
async function deleteLecture(id) {
    if (!confirm('Удалить лекцию навсегда?')) return;

    const res = await api(`/api/teacher/lectures/${id}`, { method: 'DELETE' });

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось удалить лекцию');
        return;
    }

    _allLectures = _allLectures.filter(l => Number(l.id) !== Number(id));
    renderTeacherMaterialsContent();
}

// 🔧 SPEEDUP: удаление без лишней перезагрузки
async function deleteActivity(id) {
    if (!confirm('Удалить активность навсегда? Студенты её больше не увидят, опыт сохранится.')) return;

    const res = await api(`/api/teacher/activities/${id}`, { method: 'DELETE' });

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось удалить активность');
        return;
    }

    _allActivities = _allActivities.filter(a => Number(a.id) !== Number(id));
    renderTeacherMaterialsContent();
}

// ============ МОДАЛКИ РЕДАКТИРОВАНИЯ ============
function openEditLectureModal(id) {
    const lec = _allLectures.find(l => Number(l.id) === Number(id));
    if (!lec) return;

    document.getElementById('editLectureModal')?.remove();
    _editLecFileData = null;
    _editLecFileName = null;
    _editLecFileType = null;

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
                            <label class="form-label">Файл из папки lectures</label>
                            <select id="editLecFileName" class="form-select">
                                <option value="">-- Без файла --</option>
                            </select>
                        </div>

                        <div class="text-center text-xs text-mute">— или заменить файлом с компьютера —</div>

                        <div class="rounded-2xl p-4 text-center cursor-pointer relative"
                             style="border:2px dashed var(--line-strong); background: var(--cream-50);">
                            <input type="file" id="editLecFile"
                                   class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                   onchange="handleEditLecFileSelect(this)" />
                            <i class="fas fa-cloud-upload-alt text-2xl text-mute mb-1"></i>
                            <div class="text-xs text-mute" id="editLecFileNameDisplay">
                                Нажмите, чтобы прикрепить файл с компьютера
                            </div>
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
    bindForms();
}

async function handleEditLecFileSelect(input) {
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    if (file.size > 50 * 1024 * 1024) {
        alert('Файл слишком большой (макс 50 МБ)');
        input.value = '';
        return;
    }
    _editLecFileName = file.name;
    _editLecFileType = file.type || 'application/octet-stream';
    _editLecFileData = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(file);
    });
    const disp = document.getElementById('editLecFileNameDisplay');
    if (disp) disp.textContent = `${file.name} (готов к загрузке)`;
}

function openEditActivityModal(id) {
    const act = _allActivities.find(a => Number(a.id) === Number(id));
    if (!act) return;

    document.getElementById('editActivityModal')?.remove();

    _editTempQuestions = act.questions
        ? act.questions.map(q => ({
              text: q.question_text || q.text,
              question_type: q.question_type || 'choice',
              options: q.options || ['', '', ''],
              correct: q.correct_option !== undefined ? q.correct_option : q.correct,
              correct_text: q.correct_text || ''
          }))
        : [];

    _editActFileData = null;
    _editActFileName = null;
    _editActFileType = null;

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

                        <div class="form-group mb-0">
                            <label class="form-label">Группы</label>
                            <div id="editActGroups" class="checkbox-group">
                                <label><input type="checkbox" value="3-1" class="form-checkbox edit-act-group-cb" /> 3.1</label>
                                <label><input type="checkbox" value="3-2" class="form-checkbox edit-act-group-cb" /> 3.2</label>
                                <label><input type="checkbox" value="4-1" class="form-checkbox edit-act-group-cb" /> 4.1</label>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Тип активности</label>
                                <select id="editActType" class="form-select" required onchange="handleEditActTypeChange()">
                                    <option value="custom">Задача</option>
                                    <option value="cipher">Шифр</option>
                                    <option value="quiz">Квиз</option>
                                    <option value="test">Тест</option>
                                    <option value="game">Своя игра</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Опыт (XP)</label>
                                <input type="number" id="editActXp" class="form-input" min="1" max="100" required />
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Название</label>
                            <input type="text" id="editActTitle" class="form-input" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Описание / условие</label>
                            <textarea id="editActDesc" class="form-textarea" rows="3" required></textarea>
                        </div>

                        <div id="editCustomAnswerContainer" class="form-group mb-0">
                            <label class="form-label">Правильный ответ (для задачи)</label>
                            <input type="text" id="editActCorrectAnswer" class="form-input" />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Файл из папки tasks</label>
                            <select id="editActServerFileName" class="form-select">
                                <option value="">-- Не использовать --</option>
                            </select>
                        </div>

                        <div class="text-center text-xs text-mute">— или заменить файлом с компьютера —</div>

                        <div class="rounded-2xl p-4 text-center cursor-pointer relative"
                             style="border:2px dashed var(--line-strong); background: var(--cream-50);">
                            <input type="file" id="editActFile"
                                   class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                   onchange="handleEditFileSelect(this)" />
                            <i class="fas fa-cloud-upload-alt text-2xl text-mute mb-1"></i>
                            <div class="text-xs text-mute" id="editActFileNameDisplay">
                                Нажмите, чтобы прикрепить новый файл
                            </div>
                        </div>

                        <div id="editQuizTimeLimitContainer" class="hidden form-group mb-0">
                            <label class="form-label">Время на квиз (секунд)</label>
                            <input type="number" id="editActTimeLimit" class="form-input"
                                   value="300" min="30" max="3600" />
                        </div>

                        <div id="editActQuestionsContainer"
                             class="hidden space-y-4 border-t pt-4"
                             style="border-color:var(--line);">
                            <div class="flex justify-between items-center">
                                <label class="form-label" style="margin:0;">Вопросы</label>
                                <button type="button" onclick="addEditActQuestion()"
                                        class="btn btn-secondary btn-sm">
                                    <i class="fas fa-plus"></i> Добавить вопрос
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

    document.getElementById('editActCourse').value = String(act.course || 3);
    updateTeacherSemesterOptions('editAct');
    document.getElementById('editActSemester').value = String(act.semester || 1);

    // П.9: корректное предзаполнение групп (разбор списка + фолбэк на активную группу)
    const rawGroups = act.groups || act.group || act.group_label || '';
    const groupList = Array.isArray(rawGroups)
        ? rawGroups.map(String)
        : String(rawGroups).split(/[,;\s]+/).filter(Boolean);

    document.querySelectorAll('.edit-act-group-cb').forEach(cb => {
        cb.checked = groupList.includes(cb.value);
    });

    if (!groupList.length) {
        const activeGroup = state.teacherGroupFilter || '3-1';
        document.querySelectorAll('.edit-act-group-cb').forEach(cb => {
            if (cb.value === activeGroup) cb.checked = true;
        });
    }

    document.getElementById('editActType').value = act.type || 'custom';
    document.getElementById('editActXp').value = act.xp || 10;
    document.getElementById('editActTitle').value = act.title || '';
    document.getElementById('editActDesc').value = act.description || '';
    document.getElementById('editActCorrectAnswer').value = act.correct_answer || '';
    document.getElementById('editActTimeLimit').value = act.time_limit || 300;

    loadTaskFilesForSelect('editActServerFileName', act.file_name || '');
    handleEditActTypeChange();
    renderEditQuestionsList();

    document.getElementById('editActivityForm').dataset.editId = String(id);
    bindForms();
}

function handleEditActTypeChange() {
    const type = document.getElementById('editActType')?.value;
    const isQuiz = type === 'test' || type === 'quiz';

    const cbs = document.querySelectorAll('.edit-act-group-cb');
    cbs.forEach(cb => {
        if (type === 'cipher' && cb.value !== '3-1') {
            cb.checked = false;
            cb.disabled = true;
        } else {
            cb.disabled = false;
        }
    });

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
                Нажмите «Добавить вопрос», чтобы создать первый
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
                           placeholder="Например: 42" required />
                </div>`
            : `
                <div class="space-y-2">
                    ${[0, 1, 2].map(idx => `
                        <div class="flex items-center gap-2">
                            <input type="radio" name="ecorrect_${i}" value="${idx}" class="form-radio"
                                   ${Number(q.correct) === idx ? 'checked' : ''}
                                   onchange="updateEditActQuestion(${i}, 'correct', ${idx})" />
                            <input type="text"
                                   value="${escapeHtml((q.options && q.options[idx]) || '')}"
                                   oninput="updateEditActQuestion(${i}, 'opt${idx}', this.value)"
                                   class="form-input"
                                   placeholder="Вариант ${idx + 1}" required />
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
                           placeholder="Текст вопроса" required />
                </div>

                ${typeSwitcher}
                ${body}
            </div>
        `;
    }).join('');
}

// ============ РАБОТА С ФАЙЛАМИ ============
async function loadLectureFilesForSelect(selectId, selectedFile) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    try {
        const { ok, data } = await api('/api/teacher/files/lectures');
        const files = ok && Array.isArray(data.files) ? data.files : (Array.isArray(data) ? data : []);
        sel.innerHTML = '<option value="">-- Без файла (только текст) --</option>' +
            files.map(f => `<option value="${escapeHtml(f)}" ${f === selectedFile ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('');
    } catch (e) {}
}

async function loadTaskFilesForSelect(selectId, selectedFile) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    try {
        const { ok, data } = await api('/api/teacher/files/tasks');
        const files = ok && Array.isArray(data.files) ? data.files : (Array.isArray(data) ? data : []);
        sel.innerHTML = '<option value="">-- Не использовать --</option>' +
            files.map(f => `<option value="${escapeHtml(f)}" ${f === selectedFile ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('');
    } catch (e) {}
}

async function handleFileSelect(input) {
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    if (file.size > 50 * 1024 * 1024) {
        alert('Файл слишком большой (макс 50 МБ)');
        input.value = '';
        return;
    }
    _selectedFileName = file.name;
    _selectedFileType = file.type || 'application/octet-stream';
    _selectedFileData = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(file);
    });
    const disp = document.getElementById('fileNameDisplay');
    if (disp) disp.textContent = file.name;
}

async function handleEditFileSelect(input) {
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    if (file.size > 50 * 1024 * 1024) {
        alert('Файл слишком большой (макс 50 МБ)');
        input.value = '';
        return;
    }
    _editActFileName = file.name;
    _editActFileType = file.type || 'application/octet-stream';
    _editActFileData = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(file);
    });
    const disp = document.getElementById('editActFileNameDisplay');
    if (disp) disp.textContent = file.name;
}

// ============ ПРОВЕРКА РАБОТ (ПРЕПОДАВАТЕЛЬ) — П.04, П.12, III.C ============
let _submissionsFilterActivity = 'all';
let _submissionsFilterStatus = 'all';
let _submissionsOnlyPending = false;

function renderTeacherSubmissions() {
    injectCustomStyles();

    return `
        <div class="page-wrap fade-in" style="max-width: 1024px;">
            <div class="page-header">
                <div class="page-header-icon" style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); color: #fff;">
                    <i class="fas fa-camera"></i>
                </div>
                <div class="page-header-text grow">
                    <h1>Проверка работ</h1>
                    <p>Решения студентов</p>
                </div>
                <div id="submissionsPendingBadge" class="chip"
                     style="background: var(--cream-100); border-color: var(--line); color: var(--mute); font-weight: 700; padding: 8px 14px;">
                    <i class="fas fa-clock"></i> Загрузка...
                </div>
            </div>

            <div id="submissionsFilters"></div>

            <div id="submissionsList">
                <div class="submission-card">
                    <div class="submission-card-header">
                        <div class="skeleton skeleton-line" style="width:30%;"></div>
                    </div>
                    <div class="submission-card-body">
                        <div class="skeleton" style="width:96px; height:96px; border-radius:10px;"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function setSubmissionsGroup(group) {
    state.teacherGroupFilter = group;
    state.journalGroup = group;
    _submissionsFilterActivity = 'all';
    _submissionsFilterStatus = 'all';
    _submissionsOnlyPending = false;
    document.querySelectorAll('.submissions-group-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    loadSubmissions();
}

// П.04: фильтры в «Проверке»
function setSubmissionsFilterActivity(val) {
    _submissionsFilterActivity = val || 'all';
    applySubmissionsFilters();
}
function setSubmissionsFilterStatus(val) {
    _submissionsFilterStatus = val || 'all';
    applySubmissionsFilters();
}
function toggleSubmissionsOnlyPending() {
    _submissionsOnlyPending = !_submissionsOnlyPending;
    applySubmissionsFilters();
}

function renderSubmissionsFilters() {
    const el = document.getElementById('submissionsFilters');
    if (!el) return;

    const groups = ['3-1', '3-2', '4-1'];
    const activeGroup = state.teacherGroupFilter || '3-1';

    const tabsHtml = groups.map(g => `
        <button onclick="setSubmissionsGroup('${g}')"
                data-group="${g}"
                class="tab-btn submissions-group-tab ${activeGroup === g ? 'active' : ''}">
            <i class="fas fa-users"></i> Группа ${g.replace('-', '.')}
        </button>
    `).join('');

    // Уникальные активности из загруженных работ
    const groupSubs = _submissions.filter(s => !s.group_label || s.group_label === activeGroup);
    const activitiesMap = new Map();
    groupSubs.forEach(s => {
        if (s.activity_id && !activitiesMap.has(Number(s.activity_id))) {
            activitiesMap.set(Number(s.activity_id), s.title || `#${s.activity_id}`);
        }
    });
    const activityOptions = Array.from(activitiesMap.entries()).map(([id, title]) =>
        `<option value="${id}" ${String(_submissionsFilterActivity) === String(id) ? 'selected' : ''}>${escapeHtml(title)}</option>`
    ).join('');

    const pendingCount = groupSubs.filter(s => {
        const c = Number(s.checked) || 0;
        return c !== 1 && c !== 2 && c !== 3;
    }).length;

    el.innerHTML = `
        <div class="flex gap-2 mb-4 flex-wrap">${tabsHtml}</div>
        <div class="filter-bar">
            <select class="form-select" onchange="setSubmissionsFilterActivity(this.value)">
                <option value="all" ${_submissionsFilterActivity === 'all' ? 'selected' : ''}>Все задания</option>
                ${activityOptions}
            </select>
            <select class="form-select" onchange="setSubmissionsFilterStatus(this.value)">
                <option value="all" ${_submissionsFilterStatus === 'all' ? 'selected' : ''}>Все статусы</option>
                <option value="pending" ${_submissionsFilterStatus === 'pending' ? 'selected' : ''}>Ждут проверки</option>
                <option value="correct" ${_submissionsFilterStatus === 'correct' ? 'selected' : ''}>Верно</option>
                <option value="incorrect" ${_submissionsFilterStatus === 'incorrect' ? 'selected' : ''}>Неверно</option>
                <option value="revision" ${_submissionsFilterStatus === 'revision' ? 'selected' : ''}>На доработке</option>
            </select>
            <button type="button" class="filter-btn ${_submissionsOnlyPending ? 'active' : ''}"
                    onclick="toggleSubmissionsOnlyPending()">
                <i class="fas fa-clock"></i> Ждут проверки: ${pendingCount}
            </button>
            <span class="filter-count" id="submissionsFilterCount"></span>
        </div>
    `;
}

function applySubmissionsFilters() {
    // Триггерим рендер списка без перезагрузки с сервера
    if (typeof renderSubmissionsList === 'function') {
        renderSubmissionsList();
    } else {
        loadSubmissions();
    }
}

function buildSubmissionVerdictHtml(checked, earnedXP) {
    if (checked === 1) {
        return `<span class="badge badge-mint" style="padding: 6px 12px; font-size: 13px;">
            <i class="fas fa-check"></i> Верно · +${Number(earnedXP) || 0} XP
        </span>`;
    }
    if (checked === 2) {
        return `<span class="badge badge-coral" style="padding: 6px 12px; font-size: 13px;">
            <i class="fas fa-times"></i> Неверно · 0 XP
        </span>`;
    }
    if (checked === 3) {
        return `<span class="badge badge-warn" style="padding: 6px 12px; font-size: 13px;">
            <i class="fas fa-redo"></i> На доработке
        </span>`;
    }
    return `<span class="badge badge-neutral" style="padding: 6px 12px; font-size: 13px;">
        <i class="fas fa-clock"></i> Ожидает проверки
    </span>`;
}

function updateSubmissionsPendingBadge() {
    const badge = document.getElementById('submissionsPendingBadge');
    if (!badge) return;

    const activeGroup = state.teacherGroupFilter || '3-1';
    const pending = _submissions.filter(s => {
        const gl = s.group_label || '';
        const inGroup = !gl || gl === activeGroup;
        const checked = Number(s.checked) || 0;
        return inGroup && checked !== 1 && checked !== 2 && checked !== 3;
    }).length;

    if (pending > 0) {
        badge.innerHTML = `<i class="fas fa-clock"></i> ${pending} ждут проверки`;
        badge.style.background = 'var(--peach-100)';
        badge.style.color = 'var(--peach-700)';
        badge.style.borderColor = 'var(--peach-200)';
    } else {
        badge.innerHTML = '<i class="fas fa-check-circle"></i> Все проверены';
        badge.style.background = 'var(--mint-100)';
        badge.style.color = 'var(--mint-500)';
        badge.style.borderColor = 'var(--mint-200)';
    }
}

let _submissionsCursor = 0;
function scrollToNextPending() {
    const cards = Array.from(document.querySelectorAll('.submission-card'));
    if (!cards.length) return;

    for (let i = 0; i < cards.length; i++) {
        const card = cards[(_submissionsCursor + i) % cards.length];
        const checked = Number(card.dataset.checked) || 0;
        if (checked !== 1 && checked !== 2 && checked !== 3) {
            _submissionsCursor = (_submissionsCursor + i + 1) % cards.length;
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.style.outline = '3px solid var(--rose-400)';
            card.style.outlineOffset = '4px';
            setTimeout(() => { card.style.outline = ''; }, 2000);
            return;
        }
    }
    alert('Все работы проверены ✅');
    _submissionsCursor = 0;
}

async function loadSubmissions() {
    injectCustomStyles();
    const container = document.getElementById('submissionsList');
    if (!container) return;

    const { ok, data } = await api('/api/teacher/submissions');
    if (!ok) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить работы</div>
            </div>`;
        return;
    }

    _submissions = Array.isArray(data) ? data : (Array.isArray(data.submissions) ? data.submissions : []);
    _submissionsCursor = 0;

    updateSubmissionsPendingBadge();
    renderSubmissionsFilters();
    renderSubmissionsList();
}

function renderSubmissionsList() {
    const container = document.getElementById('submissionsList');
    if (!container) return;

    const activeGroup = state.teacherGroupFilter || '3-1';

    // П.04: фильтр по группе
    let filtered = _submissions.filter(s => {
        const gl = s.group_label || '';
        return !gl || gl === activeGroup;
    });

    // П.04: фильтр по заданию
    if (_submissionsFilterActivity !== 'all') {
        filtered = filtered.filter(s => Number(s.activity_id) === Number(_submissionsFilterActivity));
    }

    // П.04: фильтр по статусу
    if (_submissionsFilterStatus !== 'all') {
        filtered = filtered.filter(s => {
            const c = Number(s.checked) || 0;
            if (_submissionsFilterStatus === 'pending') return c !== 1 && c !== 2 && c !== 3;
            if (_submissionsFilterStatus === 'correct') return c === 1;
            if (_submissionsFilterStatus === 'incorrect') return c === 2;
            if (_submissionsFilterStatus === 'revision') return c === 3;
            return true;
        });
    }

    // П.04: переключатель «Ждут проверки»
    if (_submissionsOnlyPending) {
        filtered = filtered.filter(s => {
            const c = Number(s.checked) || 0;
            return c !== 1 && c !== 2 && c !== 3;
        });
    }

    const countEl = document.getElementById('submissionsFilterCount');
    if (countEl) countEl.textContent = `Показано: ${filtered.length}`;

    if (!filtered.length) {
        container.innerHTML = emptyState(
            'fa-camera',
            'Работ пока нет',
            _submissionsOnlyPending
                ? 'Нет работ, ожидающих проверки по выбранным фильтрам.'
                : 'В выбранной группе студенты ещё не прикрепляли решения'
        );
        return;
    }

    // Сортировка: сначала непроверенные, затем по дате (новые сверху)
    const sorted = filtered.slice().sort((a, b) => {
        const ca = Number(a.checked) || 0;
        const cb = Number(b.checked) || 0;
        const aPending = (ca !== 1 && ca !== 2 && ca !== 3) ? 0 : 1;
        const bPending = (cb !== 1 && cb !== 2 && cb !== 3) ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        const da = String(a.updated_at || a.first_submitted_at || a.completed_at || a.created_at || '');
        const db = String(b.updated_at || b.first_submitted_at || b.completed_at || b.created_at || '');
        return db.localeCompare(da);
    });

    const pendingCount = sorted.filter(s => {
        const c = Number(s.checked) || 0;
        return c !== 1 && c !== 2 && c !== 3;
    }).length;

    const nextBtnHtml = pendingCount > 0
        ? `<div class="mb-4">
             <button type="button" onclick="scrollToNextPending()" class="btn btn-primary btn-sm">
                 <i class="fas fa-arrow-down"></i> Следующая работа (${pendingCount})
             </button>
           </div>`
        : '';

    container.innerHTML = nextBtnHtml + sorted.map(s => {
        const checked = Number(s.checked) || 0;
        const isCorrect = checked === 1;
        const isIncorrect = checked === 2;
        const isRevision = checked === 3;
        const earnedXP = Number(s.earned_xp) || 0;

        const correctBtnStyle = isCorrect
            ? 'background:#10b981 !important; color:#fff !important; border:1px solid #10b981 !important; box-shadow:0 4px 12px rgba(16,185,129,.35); font-weight:700;'
            : 'background:#fff; color:#1f2937; border:1px solid #e5e7eb;';

        const incorrectBtnStyle = isIncorrect
            ? 'background:#ef4444 !important; color:#fff !important; border:1px solid #ef4444 !important; box-shadow:0 4px 12px rgba(239,68,68,.35); font-weight:700;'
            : 'background:#fff; color:#1f2937; border:1px solid #e5e7eb;';

        const revisionBtnStyle = isRevision
            ? 'background:#f59e0b !important; color:#fff !important; border:1px solid #f59e0b !important; box-shadow:0 4px 12px rgba(245,158,11,.35); font-weight:700;'
            : 'background:#fff; color:#1f2937; border:1px solid #e5e7eb;';

        const photosHtml = Array.isArray(s.photos) && s.photos.length
            ? s.photos.map(p => `
                <img src="data:image/jpeg;base64,${p.photo_data}"
                     class="submission-photo"
                     onclick="openPhotoModal(this.src)"
                     title="Открыть фото" />
              `).join('')
            : (s.photo_data
                ? `<img src="data:image/jpeg;base64,${s.photo_data}"
                        class="submission-photo"
                        onclick="openPhotoModal(this.src)"
                        title="Открыть фото" />`
                : '');

        // 🔧 Время первого отправления и время изменения
        const firstStr = s.first_submitted_at || s.completed_at || s.created_at || '';
        const updatedStr = (s.updated_at && s.first_submitted_at && s.updated_at !== s.first_submitted_at)
            ? `<div class="text-xs text-mute truncate">Изменено: ${escapeHtml(formatDate(s.updated_at))}</div>`
            : '';

        const verdictHtml = buildSubmissionVerdictHtml(checked, earnedXP);

        // П.04: номер группы рядом с именем
        const groupBadge = s.group_label
            ? `<span class="submission-group-tag">${escapeHtml(String(s.group_label).replace('-', '.'))}</span>`
            : '';

        // III.C: комментарий/критерий преподавателя, если есть
        const revCriterion = s.revision_criterion || '';
        const revComment = s.revision_comment || '';
        const revisionInfoHtml = isRevision && (revCriterion || revComment)
            ? `<div class="p-3 rounded-xl mb-2"
                    style="background:#fff4e5; border:1px solid #fde68a;">
                   <div class="text-xs uppercase font-bold mb-1" style="color:#b45309;">Возврат на доработку</div>
                   ${revCriterion ? `<div class="text-sm text-ink"><b>Критерий:</b> ${escapeHtml(revCriterion)}</div>` : ''}
                   ${revComment ? `<div class="text-sm text-ink"><b>Комментарий:</b> ${escapeHtml(revComment)}</div>` : ''}
               </div>`
            : '';

        return `
            <div class="submission-card" data-submission-id="${s.id || ''}" data-student-id="${s.student_id}" data-activity-id="${s.activity_id}" data-checked="${checked}">
                <div class="submission-card-header">
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate flex items-center gap-2 flex-wrap">
                            ${escapeHtml(s.username || s.student_name || 'Студент')}
                            ${groupBadge}
                        </div>
                        <div class="text-xs text-mute truncate">${escapeHtml(s.title || 'Задача')}</div>
                        <div class="text-xs text-mute truncate">Отправлено: ${escapeHtml(formatDate(firstStr))}</div>
                        ${updatedStr}
                    </div>
                    <div class="flex items-center gap-2 shrink-0 flex-wrap">
                        <button type="button"
                                class="btn btn-sm js-sub-correct"
                                onclick="checkSubmission(${s.id || 0}, ${s.student_id}, ${s.activity_id}, 1)"
                                style="${correctBtnStyle}">
                            <i class="fas fa-check"></i> Верно
                        </button>
                        <button type="button"
                                class="btn btn-sm js-sub-incorrect"
                                onclick="checkSubmission(${s.id || 0}, ${s.student_id}, ${s.activity_id}, 2)"
                                style="${incorrectBtnStyle}">
                            <i class="fas fa-times"></i> Неверно
                        </button>
                        <button type="button"
                                class="btn btn-sm js-sub-revision"
                                onclick="openRevisionModal(${s.id || 0}, ${s.student_id}, ${s.activity_id})"
                                style="${revisionBtnStyle}">
                            <i class="fas fa-redo"></i> На доработку
                        </button>
                        <button type="button"
                                class="btn-icon"
                                onclick="checkSubmission(${s.id || 0}, ${s.student_id}, ${s.activity_id}, 0)"
                                title="Сбросить отметку">
                            <i class="fas fa-undo"></i>
                        </button>
                    </div>
                </div>
                <div class="submission-card-body space-y-4">
                    <div class="js-sub-verdict">${verdictHtml}</div>
                    ${revisionInfoHtml}

                    <div>
                        <div class="text-xs uppercase font-bold text-mute mb-2">Ответ студента</div>
                        <div class="p-3 rounded-xl" style="background:var(--cream-50); border:1px solid var(--line);">
                            <div class="font-bold text-ink whitespace-pre-wrap break-words">${escapeHtml(s.answer_text || '—')}</div>
                        </div>
                    </div>

                    <div>
                        <div class="text-xs uppercase font-bold text-mute mb-2">Пояснение решения</div>
                        <div class="p-3 rounded-xl" style="background:var(--cream-50); border:1px solid var(--line);">
                            <div class="text-ink whitespace-pre-wrap break-words" style="font-size: 14px;">${escapeHtml(s.explanation || 'Без пояснения')}</div>
                        </div>
                    </div>

                    <div>
                        <div class="text-xs uppercase font-bold text-mute mb-2">Фото решения</div>
                        <div class="flex flex-wrap gap-3 items-start">
                            ${photosHtml || '<span class="text-xs text-mute">Фото отсутствует</span>'}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// III.C: модалка возврата на доработку
function openRevisionModal(rowId, studentId, activityId) {
    document.getElementById('revisionModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'revisionModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('revisionModal').remove()">
            <div class="modal" style="max-width: 520px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:#fff4e5; color:#b45309;">
                            <i class="fas fa-redo"></i>
                        </div>
                        <h2 style="margin:0;">Вернуть на доработку</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('revisionModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body space-y-4">
                    <div class="text-sm text-mute">
                        Студент увидит ваш комментарий и сможет исправить только то, что нужно.
                        XP начислится один раз после того, как вы примете итоговую версию.
                    </div>
                    <div class="form-group mb-0">
                        <label class="form-label">Критерий (что именно не так)</label>
                        <select id="revisionCriterionInput" class="form-select">
                            <option value="">— выберите критерий —</option>
                            <option value="Неверный ответ">Неверный ответ</option>
                            <option value="Неполное решение">Неполное решение</option>
                            <option value="Ошибка в вычислениях">Ошибка в вычислениях</option>
                            <option value="Нет пояснения">Нет пояснения</option>
                            <option value="Непонятное оформление">Непонятное оформление</option>
                            <option value="Другое">Другое</option>
                        </select>
                    </div>
                    <div class="form-group mb-0">
                        <label class="form-label">Комментарий студенту</label>
                        <textarea id="revisionCommentInput" class="form-textarea" rows="3"
                                  placeholder="Что исправить и на что обратить внимание"></textarea>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary"
                            onclick="document.getElementById('revisionModal').remove()">
                        Отмена
                    </button>
                    <button type="button" class="btn btn-primary"
                            onclick="submitRevision(${rowId}, ${studentId}, ${activityId})">
                        <i class="fas fa-paper-plane"></i> Отправить на доработку
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('revisionCriterionInput')?.focus(), 50);
}

async function submitRevision(rowId, studentId, activityId) {
    const criterion = document.getElementById('revisionCriterionInput')?.value || '';
    const comment = document.getElementById('revisionCommentInput')?.value.trim() || '';

    if (!criterion && !comment) {
        alert('Укажите критерий или комментарий');
        return;
    }

    const res = await api('/api/teacher/completions/check', {
        method: 'PATCH',
        body: JSON.stringify({
            studentId,
            activityId,
            verdict: 3,
            checked: 3,
            revision_criterion: criterion,
            revision_comment: comment
        })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось отправить на доработку');
        return;
    }

    document.getElementById('revisionModal')?.remove();

    const item = _submissions.find(s => Number(s.student_id) === Number(studentId) && Number(s.activity_id) === Number(activityId));
    if (item) {
        item.checked = 3;
        item.earned_xp = Number(res.data?.earned_xp) || 0;
        item.revision_criterion = criterion;
        item.revision_comment = comment;
    }

    updateSubmissionsPendingBadge();
    renderSubmissionsList();
}

async function checkSubmission(rowId, studentId, activityId, checkedValue) {
    let res = await api('/api/teacher/completions/check', {
        method: 'PATCH',
        body: JSON.stringify({ studentId, activityId, verdict: checkedValue, checked: checkedValue })
    });

    if (!res.ok && rowId) {
        res = await api(`/api/teacher/submissions/${rowId}`, {
            method: 'PATCH',
            body: JSON.stringify({ studentId, activityId, checked: checkedValue })
        });
    }

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось сохранить отметку');
        await loadSubmissions();
        return;
    }

    const earnedXP = Number(res.data?.earned_xp) || 0;

    const item = _submissions.find(s => Number(s.student_id) === Number(studentId) && Number(s.activity_id) === Number(activityId));
    if (item) {
        item.checked = checkedValue;
        item.earned_xp = earnedXP;
    }

    const card = document.querySelector(`.submission-card[data-student-id="${studentId}"][data-activity-id="${activityId}"]`);
    if (!card) return;

    // П.04: обновляем data-checked на карточке
    card.dataset.checked = String(checkedValue);

    const btnOk = card.querySelector('.js-sub-correct');
    const btnFail = card.querySelector('.js-sub-incorrect');
    const btnRev = card.querySelector('.js-sub-revision');

    const greenStyle = 'background:#10b981 !important; color:#fff !important; border:1px solid #10b981 !important; box-shadow:0 4px 12px rgba(16,185,129,.35); font-weight:700;';
    const redStyle = 'background:#ef4444 !important; color:#fff !important; border:1px solid #ef4444 !important; box-shadow:0 4px 12px rgba(239,68,68,.35); font-weight:700;';
    const amberStyle = 'background:#f59e0b !important; color:#fff !important; border:1px solid #f59e0b !important; box-shadow:0 4px 12px rgba(245,158,11,.35); font-weight:700;';
    const whiteStyle = 'background:#fff; color:#1f2937; border:1px solid #e5e7eb;';

    if (btnOk) btnOk.setAttribute('style', checkedValue === 1 ? greenStyle : whiteStyle);
    if (btnFail) btnFail.setAttribute('style', checkedValue === 2 ? redStyle : whiteStyle);
    if (btnRev) btnRev.setAttribute('style', checkedValue === 3 ? amberStyle : whiteStyle);

    const verdictEl = card.querySelector('.js-sub-verdict');
    if (verdictEl) {
        verdictEl.innerHTML = buildSubmissionVerdictHtml(checkedValue, earnedXP);
    }

    // П.04: обновляем бейдж «ждут проверки» после изменения статуса
    updateSubmissionsPendingBadge();

    // П.04: после оценки — автопереход к следующей непроверенной из выборки
    setTimeout(() => {
        if (checkedValue === 1 || checkedValue === 2) {
            const pendingNow = Array.from(document.querySelectorAll('.submission-card'))
                .filter(c => {
                    const ck = Number(c.dataset.checked) || 0;
                    return ck !== 1 && ck !== 2 && ck !== 3;
                });
            if (pendingNow.length) {
                const nextCard = pendingNow[0];
                nextCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                nextCard.style.outline = '3px solid var(--rose-400)';
                nextCard.style.outlineOffset = '4px';
                setTimeout(() => { nextCard.style.outline = ''; }, 2000);
            }
        }
    }, 200);
}

// ============ РЕЙТИНГ (ПРЕПОДАВАТЕЛЬ) ============
let _teacherLeaderboardMode = 'experience';

function renderTeacherLeaderboard() {
    const groups = ['3-1', '3-2', '4-1'];
    const activeGroup = state.teacherGroupFilter || '3-1';
    const mode = _teacherLeaderboardMode || 'experience';

    const tabsHtml = groups.map(g => `
        <button onclick="setTeacherLeaderboardGroup('${g}')"
                data-group="${g}"
                class="tab-btn teacher-leaderboard-tab ${activeGroup === g ? 'active' : ''}">
            <i class="fas fa-users"></i> Группа ${g.replace('-', '.')}
        </button>
    `).join('');

    const modeBtn = (m, icon, label) => `
        <button onclick="setTeacherLeaderboardMode('${m}')"
                class="tab-btn ${mode === m ? 'active' : ''}">
            <i class="fas ${icon}"></i> ${label}
        </button>
    `;

    return `
        <div class="page-wrap fade-in" style="max-width: 780px;">
            <div class="page-header">
                <div class="page-header-icon" style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); color: #fff;">
                    <i class="fas fa-trophy"></i>
                </div>
                <div class="page-header-text">
                    <h1>Рейтинг группы</h1>
                    <p>Опыт (XP) и баллы журнала</p>
                </div>
            </div>

            <div class="flex gap-2 mb-4 flex-wrap">${tabsHtml}</div>

            <div class="flex gap-2 mb-6 flex-wrap">
                ${modeBtn('experience', 'fa-bolt', 'По опыту')}
                ${modeBtn('points', 'fa-star', 'По баллам')}
            </div>

            <div id="teacherLeaderboardContent" class="space-y-3">
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:30%;"></div></div>
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:40%;"></div></div>
            </div>
        </div>
    `;
}

function setTeacherLeaderboardGroup(group) {
    state.teacherGroupFilter = group;
    state.journalGroup = group;
    document.querySelectorAll('.teacher-leaderboard-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    loadTeacherLeaderboard();
}

function setTeacherLeaderboardMode(mode) {
    _teacherLeaderboardMode = mode;
    render();
}

async function loadTeacherLeaderboard() {
    const container = document.getElementById('teacherLeaderboardContent');
    if (!container) return;

    const group = state.teacherGroupFilter || '3-1';
    const { ok, data } = await api(`/api/teacher/leaderboard/${group}`);
    if (!ok) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить рейтинг</div>
            </div>`;
        return;
    }

    const mode = _teacherLeaderboardMode || 'experience';
    const list = mode === 'points'
        ? (Array.isArray(data.by_points) ? data.by_points : [])
        : (Array.isArray(data.by_experience) ? data.by_experience : []);

    if (!list.length) {
        container.innerHTML = emptyState('fa-users', 'Пока никого нет', 'В этой группе ещё нет студентов');
        return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    container.innerHTML = list.map((s, i) => {
        const isXP = mode === 'experience';
        const valueHtml = isXP
            ? `<div class="font-extrabold text-lg" style="color:var(--rose-500); line-height:1;">${Number(s.experience) || 0}</div>
               <div class="text-[10px] uppercase tracking-wider text-mute font-bold">XP</div>`
            : `<div class="font-extrabold text-lg" style="color:var(--lav-500); line-height:1;">${Number(s.journal_points) || 0}</div>
               <div class="text-[10px] uppercase tracking-wider text-mute font-bold">Баллы · оценка ${Number(s.grade) || 0}</div>`;

        return `
            <div class="card p-4 flex items-center gap-4">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-lg shrink-0"
                     style="${i < 3 ? 'background: linear-gradient(135deg, var(--rose-100), var(--rose-200)); color:var(--rose-600);' : 'background:var(--cream-100); color:var(--mute);'}">
                    ${i < 3 ? medals[i] : i + 1}
                </div>
                <div class="grow">
                    <div class="font-bold text-ink truncate">${escapeHtml(s.username || '')}</div>
                </div>
                <div class="text-right shrink-0">
                    ${valueHtml}
                </div>
            </div>`;
    }).join('');
}

// ============ III.A: СЦЕНАРИЙ ЗАНЯТИЯ ДЛЯ ГРУППЫ ============
let _scenarioPublishedUrl = null;

// Хелпер для datetime-local (патч: рядом с formatLessonDate)
function localDateTimeStr(d = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 🔧 NEW: openScenarioModal теперь поддерживает режим редактирования (id !== undefined)
async function openScenarioModal(id = null) {
    document.getElementById('scenarioModal')?.remove();
    _scenarioPublishedUrl = null;
    _editingScenarioId = id ? Number(id) : null;

    let sc = null;
    if (id) {
        sc = _teacherScenarios.find(s => Number(s.id) === Number(id));
        if (!sc) {
            alert('Сценарий не найден');
            _editingScenarioId = null;
            return;
        }
    }

    const group = sc ? sc.group_label : (state.teacherGroupFilter || '3-1');
    const [course, semester] = group.split('-').map(Number);

    const lectures = _allLectures.filter(l => Number(l.course) === course && Number(l.semester) === semester).sort(naturalTitleSort);
    const tests = _allActivities.filter(a => Number(a.course) === course && Number(a.semester) === semester && (a.type === 'test' || a.type === 'quiz')).sort(naturalTitleSort);
    const tasks = _allActivities.filter(a => Number(a.course) === course && Number(a.semester) === semester && a.type === 'custom').sort(naturalTitleSort);

    const sel = (cur, val) => cur && Number(cur) === Number(val) ? 'selected' : '';
    const lecOptions = lectures.map(l => `<option value="${l.id}" ${sel(sc?.lecture_id, l.id)}>${escapeHtml(l.title)}</option>`).join('');
    const testOptions = tests.map(t => `<option value="${t.id}" ${sel(sc?.test_id, t.id)}>${escapeHtml(t.title)}</option>`).join('');
    const taskOptions = tasks.map(t => `<option value="${t.id}" ${sel(sc?.task_id, t.id)}>${escapeHtml(t.title)}</option>`).join('');

    const dateVal = sc ? sc.date : localDateTimeStr();
    const deadlineVal = sc && sc.deadline ? sc.deadline : '';
    const xpVal = sc ? (Number(sc.xp) || 0) : 20;

    const modal = document.createElement('div');
    modal.id = 'scenarioModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('scenarioModal').remove()">
            <div class="modal" style="max-width: 640px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-calendar-check"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 style="margin:0;">${sc ? 'Редактировать сценарий' : 'Сценарий занятия'}</h2>
                            <div class="text-xs text-mute truncate">Группа ${group.replace('-', '.')}${sc ? ` · ID ${sc.id}` : ''}</div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('scenarioModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body space-y-4">
                    <div class="text-sm text-mute">
                        ${sc
                            ? 'Измените нужные поля и сохраните. Уже принятые студентами занятия обновятся для всех.'
                            : 'Соберите занятие из готовых материалов. После публикации студенты увидят лекцию, тест и задачу с общим дедлайном. QR-код ведёт на страницу занятия.'}
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">Начало занятия</label>
                        <input type="datetime-local" id="scenarioDate" class="form-input" value="${dateVal}" />
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">Лекция</label>
                        <select id="scenarioLecture" class="form-select">
                            <option value="">— не включать —</option>
                            ${lecOptions}
                        </select>
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">Тест / квиз</label>
                        <select id="scenarioTest" class="form-select">
                            <option value="">— не включать —</option>
                            ${testOptions}
                        </select>
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">Задача</label>
                        <select id="scenarioTask" class="form-select">
                            <option value="">— не включать —</option>
                            ${taskOptions}
                        </select>
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">Дедлайн для студентов</label>
                        <input type="datetime-local" id="scenarioDeadline" class="form-input" value="${deadlineVal}" />
                    </div>

                    <div class="form-group mb-0">
                        <label class="form-label">XP за полное выполнение</label>
                        <input type="number" id="scenarioXp" class="form-input" value="${xpVal}" min="0" max="1000" />
                    </div>

                    <div id="scenarioPublishedBox" class="hidden"></div>
                </div>
                <div class="modal-footer" style="justify-content: space-between;">
                    <div>
                        <button type="button" id="scenarioPreviewBtn"
                                class="btn btn-secondary"
                                onclick="openScenarioAsStudentPreview()">
                            <i class="fas fa-eye"></i> Как видит студент
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button type="button" class="btn btn-secondary"
                                onclick="document.getElementById('scenarioModal').remove()">
                            Закрыть
                        </button>
                        <button type="button" class="btn btn-primary"
                                onclick="publishScenario()">
                            <i class="fas ${sc ? 'fa-save' : 'fa-paper-plane'}"></i>
                            ${sc ? 'Сохранить' : 'Опубликовать'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// 🔧 NEW: publishScenario умеет и создавать (POST), и редактировать (PUT)
async function publishScenario() {
    const group = state.teacherGroupFilter || '3-1';
    const date = document.getElementById('scenarioDate')?.value || '';
    const lectureId = document.getElementById('scenarioLecture')?.value || null;
    const testId = document.getElementById('scenarioTest')?.value || null;
    const taskId = document.getElementById('scenarioTask')?.value || null;
    const deadline = document.getElementById('scenarioDeadline')?.value || null;
    const xp = Number(document.getElementById('scenarioXp')?.value) || 0;

    if (!lectureId && !testId && !taskId) {
        alert('Выберите хотя бы один материал');
        return;
    }

    // При редактировании берём группу из самого сценария (может отличаться от активного фильтра)
    let useGroup = group;
    if (_editingScenarioId) {
        const sc = _teacherScenarios.find(s => Number(s.id) === Number(_editingScenarioId));
        if (sc && sc.group_label) useGroup = sc.group_label;
    }

    const payload = {
        group: useGroup,
        date,
        lecture_id: lectureId ? Number(lectureId) : null,
        test_id: testId ? Number(testId) : null,
        task_id: taskId ? Number(taskId) : null,
        deadline,
        xp
    };

    const isEdit = !!_editingScenarioId;
    const url = isEdit ? `/api/teacher/scenarios/${_editingScenarioId}` : '/api/teacher/scenario';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await api(url, { method, body: JSON.stringify(payload) });

    if (!res.ok) {
        console.error('publishScenario error:', res);
        const errMsg = res.data?.message || res.data?.error || `HTTP ${res.status}`;
        alert(`Не удалось ${isEdit ? 'сохранить' : 'опубликовать'} сценарий: ` + errMsg);
        return;
    }

    if (isEdit) {
        // 🔧 FIX: после сохранения закрываем модалку и обновляем списки
        document.getElementById('scenarioModal')?.remove();
        _editingScenarioId = null;
        const refreshGroup = state.teacherGroupFilter || '3-1';
        await loadTeacherScenarios(refreshGroup);
        if (document.getElementById('scenariosListContent')) {
            await loadScenariosList(refreshGroup);
        }
        if (document.getElementById('teacherMaterialsContent')) {
            renderTeacherMaterialsContent();
        }
        return;
    }

    // create: показываем QR-код как раньше
    const shareUrl = res.data?.url || `${window.location.origin}/?scenario=${encodeURIComponent(useGroup)}&date=${encodeURIComponent(date)}`;
    _scenarioPublishedUrl = shareUrl;

    // 🔧 NEW: обновляем inline-секцию в фоне, не закрывая модалку
    loadTeacherScenarios(useGroup).then(() => {
        const scenPanel = document.querySelector('#teacherMaterialsContent > .panel');
        const grid = document.querySelector('#teacherMaterialsContent > .grid');
        const newHtml = renderTeacherScenariosSection();
        if (!newHtml) return;
        const temp = document.createElement('div');
        temp.innerHTML = newHtml;
        const freshPanel = temp.firstElementChild;
        if (scenPanel) {
            scenPanel.replaceWith(freshPanel);
        } else if (grid) {
            grid.parentNode.insertBefore(freshPanel, grid);
        }
    });

    const box = document.getElementById('scenarioPublishedBox');
    if (box) {
        box.classList.remove('hidden');
        box.innerHTML = `
            <div class="p-4 rounded-xl" style="background:var(--mint-50); border:1px solid var(--mint-200);">
                <div class="font-bold text-ink mb-2">
                    <i class="fas fa-check-circle" style="color:var(--mint-500);"></i>
                    Сценарий опубликован
                </div>
                <div class="text-sm text-mute mb-3">Студенты группы ${useGroup.replace('-', '.')} уже видят занятие.</div>
                <div class="flex items-center gap-4 flex-wrap">
                    <div class="qr-box">
                        <img src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(shareUrl)}"
                             alt="QR-код занятия"
                             onerror="this.style.display='none'" />
                        <div class="qr-box-caption">QR-код занятия</div>
                    </div>
                    <div class="min-w-0">
                        <div class="text-xs uppercase font-bold text-mute mb-1">Ссылка</div>
                        <div class="text-sm text-ink mono" style="overflow-wrap:anywhere;">${escapeHtml(shareUrl)}</div>
                    </div>
                </div>
            </div>`;
    }
}

function openScenarioAsStudentPreview() {
    const group = state.teacherGroupFilter || '3-1';
    const box = document.getElementById('scenarioPublishedBox');
    const lectureTitle = document.getElementById('scenarioLecture')?.selectedOptions[0]?.textContent || '';
    const testTitle = document.getElementById('scenarioTest')?.selectedOptions[0]?.textContent || '';
    const taskTitle = document.getElementById('scenarioTask')?.selectedOptions[0]?.textContent || '';
    const date = document.getElementById('scenarioDate')?.value || '';
    const deadline = document.getElementById('scenarioDeadline')?.value || '';

    document.getElementById('scenarioPreviewModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'scenarioPreviewModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('scenarioPreviewModal').remove()">
            <div class="modal" style="max-width: 560px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-eye"></i>
                        </div>
                        <h2 style="margin:0;">Как видит студент</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('scenarioPreviewModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="preview-mode-banner">
                        <i class="fas fa-eye"></i>
                        Режим предпросмотра · Группа ${group.replace('-', '.')}
                    </div>
                    <div class="prep-plan">
                        <div class="prep-plan-head">
                            <div class="prep-plan-title">
                                <i class="fas fa-calendar-check"></i>
                                Занятие ${escapeHtml(formatLessonDate(date))}
                            </div>
                            ${deadline ? `<div class="prep-plan-date">
                                <i class="fas fa-hourglass-half"></i>
                                до ${escapeHtml(formatDate(deadline))}
                            </div>` : ''}
                            ${(() => {
                                const xp = Number(document.getElementById('scenarioXp')?.value) || 0;
                                return xp > 0 ? `<div class="prep-plan-date" style="color:var(--rose-500);"><i class="fas fa-star"></i> +${xp} XP</div>` : '';
                            })()}
                        </div>
                        <div class="mb-4 p-3 rounded-xl text-center text-sm"
                             style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                            <i class="fas fa-check-circle"></i> Студент нажимает «Принял» → появляются чекбоксы
                        </div>
                        <ol class="prep-steps">
                            ${lectureTitle && lectureTitle !== '— не включать —' ? `
                                <li class="prep-step">
                                    <div class="prep-step-icon"><i class="fas fa-book"></i></div>
                                    <div class="prep-step-main">
                                        <div class="prep-step-title">Лекция: ${escapeHtml(lectureTitle)}</div>
                                    </div>
                                </li>` : ''}
                            ${testTitle && testTitle !== '— не включать —' ? `
                                <li class="prep-step">
                                    <div class="prep-step-icon"><i class="fas fa-square-check"></i></div>
                                    <div class="prep-step-main">
                                        <div class="prep-step-title">Тест: ${escapeHtml(testTitle)}</div>
                                    </div>
                                </li>` : ''}
                            ${taskTitle && taskTitle !== '— не включать —' ? `
                                <li class="prep-step">
                                    <div class="prep-step-icon"><i class="fas fa-pen-fancy"></i></div>
                                    <div class="prep-step-main">
                                        <div class="prep-step-title">Задача: ${escapeHtml(taskTitle)}</div>
                                    </div>
                                </li>` : ''}
                        </ol>
                        <div class="mt-4 space-y-2">
                            ${lectureTitle && lectureTitle !== '— не включать —' ? `<div class="flex items-center gap-2 text-sm"><i class="far fa-square"></i> Открыл лекцию</div>` : ''}
                            ${testTitle && testTitle !== '— не включать —' ? `<div class="flex items-center gap-2 text-sm"><i class="far fa-square"></i> Решил тест</div>` : ''}
                            ${taskTitle && taskTitle !== '— не включать —' ? `<div class="flex items-center gap-2 text-sm"><i class="far fa-square"></i> Отправил задачу</div>` : ''}
                            <div class="text-xs text-mute mt-2">Отмечено: 0 из ${[lectureTitle, testTitle, taskTitle].filter(t => t && t !== '— не включать —').length} · «Выполнено» — когда все галочки</div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary"
                            onclick="document.getElementById('scenarioPreviewModal').remove()">
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// 🔧 NEW: список сценариев группы для преподавателя
async function openScenariosListModal() {
    const group = state.teacherGroupFilter || '3-1';
    document.getElementById('scenariosListModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'scenariosListModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('scenariosListModal').remove()">
            <div class="modal" style="max-width: 760px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center" style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-calendar-check"></i>
                        </div>
                        <div>
                            <h2 style="margin:0;">Сценарии группы ${escapeHtml(group.replace('-', '.'))}</h2>
                            <div class="text-xs text-mute">Все созданные занятия</div>
                        </div>
                    </div>
                    <button class="btn-icon" onclick="document.getElementById('scenariosListModal').remove()"><i class="fas fa-times"></i></button>
                </div>
                <div class="modal-body">
                    <div id="scenariosListContent">
                        <div class="skeleton skeleton-line" style="width:60%;"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="document.getElementById('scenariosListModal').remove()">Закрыть</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
    await loadScenariosList(group);
}

async function loadScenariosList(group) {
    const c = document.getElementById('scenariosListContent');
    if (!c) return;
    const res = await api(`/api/teacher/scenarios?group=${encodeURIComponent(group)}`);
    if (!res.ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить сценарии</div>';
        return;
    }
    const list = res.data.scenarios || [];
    // 🔧 NEW: синхронизация с inline-секцией
    _teacherScenarios = list;
    if (!list.length) {
        c.innerHTML = '<div class="text-mute">Сценариев пока нет</div>';
        return;
    }
    c.innerHTML = list.map(sc => `
        <div class="p-4 rounded-xl mb-3" style="background:var(--cream-50); border:1px solid var(--line);">
            <div class="flex justify-between items-start gap-3 flex-wrap mb-2">
                <div class="min-w-0">
                    <div class="font-bold text-ink">
                        <i class="fas fa-calendar-check" style="color:var(--lav-500);"></i>
                        Занятие ${escapeHtml(formatLessonDate(sc.date))}
                    </div>
                    <div class="text-xs text-mute flex items-center gap-2 flex-wrap mt-1">
                        <span class="chip">ID ${sc.id}</span>
                        ${sc.xp > 0 ? `<span class="badge badge-rose"><i class="fas fa-star"></i> ${sc.xp} XP</span>` : ''}
                        ${sc.deadline ? `<span>до ${escapeHtml(formatDate(sc.deadline))}</span>` : ''}
                    </div>
                </div>
                <div class="flex gap-1 shrink-0">
                    <button class="btn btn-secondary btn-sm" onclick="copyScenarioLink(${sc.id})" title="Скопировать ссылку">
                        <i class="fas fa-link"></i>
                    </button>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('scenariosListModal').remove(); openScenarioModal(${sc.id})" title="Редактировать">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('scenariosListModal').remove(); openScenarioById(${sc.id})" title="Открыть как студент">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteScenario(${sc.id})" title="Удалить">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            <div class="text-sm text-ink space-y-1">
                ${sc.lecture_title ? `<div><i class="fas fa-book" style="color:var(--lav-500);"></i> ${escapeHtml(sc.lecture_title)}</div>` : ''}
                ${sc.test_title ? `<div><i class="fas fa-square-check" style="color:var(--peach-500);"></i> ${escapeHtml(sc.test_title)}</div>` : ''}
                ${sc.task_title ? `<div><i class="fas fa-pen-fancy" style="color:var(--rose-500);"></i> ${escapeHtml(sc.task_title)}</div>` : ''}
            </div>
        </div>
    `).join('');
}

function copyScenarioLink(id) {
    const url = `${window.location.origin}/scenario/${id}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => alert('Ссылка скопирована:\n' + url));
    } else {
        prompt('Скопируйте ссылку:', url);
    }
}

// 🔧 SPEEDUP: удаляем локально, без лишней перезагрузки списка сценариев
async function deleteScenario(id) {
    if (!confirm('Удалить сценарий? Студенты больше не смогут его открыть по QR.')) return;
    const res = await api(`/api/teacher/scenarios/${id}`, { method: 'DELETE' });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось удалить');
        return;
    }
    // 🔧 обновляем локальный массив
    _teacherScenarios = _teacherScenarios.filter(s => Number(s.id) !== Number(id));
    // если открыта модалка со списком — перерисовываем её содержимое
    if (document.getElementById('scenariosListContent')) {
        await loadScenariosList(state.teacherGroupFilter || '3-1');
    }
    if (document.getElementById('teacherMaterialsContent')) {
        renderTeacherMaterialsContent();
    }
}

// ============ III.B: РАЗБОР ОШИБОК ПО ВОПРОСАМ ============
let _analyticsAttemptsMode = 'first';

function openQuestionAnalyticsModal(activityId) {
    document.getElementById('questionAnalyticsModal')?.remove();

    const act = _allActivities.find(a => Number(a.id) === Number(activityId));
    _analyticsAttemptsMode = 'first';

    const modal = document.createElement('div');
    modal.id = 'questionAnalyticsModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('questionAnalyticsModal').remove()">
            <div class="modal" style="max-width: 760px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-chart-bar"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 class="truncate" style="margin:0;">Разбор ошибок</h2>
                            <div class="text-xs text-mute truncate">${escapeHtml(act?.title || 'Тест')}</div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('questionAnalyticsModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="flex items-center gap-2 mb-4 flex-wrap">
                        <div class="attempts-switch">
                            <button type="button" class="active" data-attempts="first"
                                    onclick="setAnalyticsAttempts('first', ${activityId})">
                                Первые попытки
                            </button>
                            <button type="button" data-attempts="repeat"
                                    onclick="setAnalyticsAttempts('repeat', ${activityId})">
                                Повторные попытки
                            </button>
                        </div>
                    </div>
                    <div id="questionAnalyticsContent">
                        <div class="skeleton skeleton-line" style="width:60%;"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary"
                            onclick="document.getElementById('questionAnalyticsModal').remove()">
                        Закрыть
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    loadQuestionAnalytics(activityId);
}

function setAnalyticsAttempts(mode, activityId) {
    _analyticsAttemptsMode = mode;
    document.querySelectorAll('#questionAnalyticsModal [data-attempts]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.attempts === mode);
    });
    loadQuestionAnalytics(activityId);
}

async function loadQuestionAnalytics(activityId) {
    const c = document.getElementById('questionAnalyticsContent');
    if (!c) return;

    const { ok, data } = await api(`/api/teacher/activities/${activityId}/analytics?attempts=${_analyticsAttemptsMode}`);
    if (!ok) {
        c.innerHTML = `
            <div class="p-5 rounded-xl text-sm"
                 style="background:var(--cream-50); border:1px dashed var(--line); color:var(--mute);">
                <i class="fas fa-info-circle mr-1"></i>
                Аналитика пока недоступна. Сервер должен вернуть данные по вопросам.
            </div>`;
        return;
    }

    const questions = Array.isArray(data.questions) ? data.questions : [];
    if (!questions.length) {
        c.innerHTML = '<div class="text-sm text-mute">Нет данных по вопросам</div>';
        return;
    }

    c.innerHTML = questions.map((q, i) => {
        const correctPct = Math.round(Number(q.correct_pct) || 0);
        const total = Number(q.total) || 0;
        const distribution = Array.isArray(q.distribution) ? q.distribution : [];
        const maxCount = Math.max(1, ...distribution.map(d => Number(d.count) || 0));

        const distHtml = distribution.map((d, idx) => {
            const count = Number(d.count) || 0;
            const pct = Math.round((count / maxCount) * 100);
            const isCorrect = d.is_correct === true || Number(d.is_correct) === 1;
            const isChosenWrong = !isCorrect && count > 0 && idx !== 0; // условно
            return `
                <div class="answer-row ${isCorrect ? 'is-correct' : ''} ${isChosenWrong ? 'is-chosen-wrong' : ''}">
                    <span class="answer-label">${String.fromCharCode(65 + idx)}</span>
                    <div class="answer-bar">
                        <div class="answer-bar-fill" style="width:${pct}%"></div>
                    </div>
                    <span class="answer-count">${count} (${total ? Math.round((count / total) * 100) : 0}%)</span>
                </div>`;
        }).join('');

        return `
            <div class="question-analytics mb-3">
                <div class="question-analytics-head">
                    <div class="question-analytics-title">
                        <span class="chip question-num">#${i + 1}</span>
                        <span style="overflow-wrap:anywhere;">${escapeHtml(q.text || '')}</span>
                    </div>
                    <div class="question-analytics-meta">
                        <span class="badge ${correctPct >= 70 ? 'badge-mint' : correctPct >= 40 ? 'badge-warn' : 'badge-coral'}">
                            <i class="fas fa-check"></i> ${correctPct}% верно
                        </span>
                        <span class="chip">${total} ответ${total === 1 ? '' : (total >= 2 && total <= 4 ? 'а' : 'ов')}</span>
                    </div>
                </div>
                ${distHtml ? `<div class="answer-distribution">${distHtml}</div>` : '<div class="text-xs text-mute">Нет распределения по вариантам</div>'}
            </div>`;
    }).join('') + `
        <div class="question-analytics-note">
            <i class="fas fa-info-circle mr-1"></i>
            Учитываются ${_analyticsAttemptsMode === 'first' ? 'первые' : 'повторные'} попытки студентов.
            Для справедливого сравнения смотрите оба режима.
        </div>`;
}

// ============ ПЛАН ПОДГОТОВКИ К СЛЕДУЮЩЕЙ ПАРЕ (задаёт преподаватель) ============
let _prepPlanDraft = null;

async function openPrepPlanModal() {
    if (!_allLectures.length && !_allActivities.length) {
        await loadTeacherMaterials();
    }
    const group = state.teacherGroupFilter || '3-1';
    const res = await api(`/api/teacher/prep-plan/${group}`);
    const plan = res.ok ? res.data.plan : null;

    _prepPlanDraft = {
        group,
        title: plan?.title || 'Подготовка к следующей паре',
        date: plan?.date || '',
        steps: Array.isArray(plan?.steps) ? plan.steps.map(s => ({ ...s })) : []
    };
    if (!_prepPlanDraft.steps.length) {
        _prepPlanDraft.steps = [{ type: 'lecture', lecture_id: null, activity_id: null, title: '', time: '', action: 'Открыть страницу' }];
    }

    document.getElementById('prepPlanModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'prepPlanModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('prepPlanModal').remove()">
            <div class="modal" style="max-width: 640px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center" style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-list-check"></i>
                        </div>
                        <div>
                            <h2 style="margin:0;">План к следующей паре</h2>
                            <div class="text-xs text-mute">Группа ${escapeHtml(group.replace('-', '.'))}</div>
                        </div>
                    </div>
                    <button class="btn-icon" onclick="document.getElementById('prepPlanModal').remove()"><i class="fas fa-times"></i></button>
                </div>
                <div class="modal-body space-y-4">
                    <div class="form-group mb-0">
                        <label class="form-label">Заголовок плана</label>
                        <input type="text" id="ppTitle" class="form-input" value="${escapeHtml(_prepPlanDraft.title)}" />
                    </div>
                    <div class="form-group mb-0">
                        <label class="form-label">Дата занятия (для подписи)</label>
                        <input type="date" id="ppDate" class="form-input" value="${escapeHtml(_prepPlanDraft.date || '')}" />
                    </div>
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <label class="form-label" style="margin:0;">Шаги (до 3)</label>
                            <button type="button" class="btn btn-secondary btn-sm" onclick="addPrepStep()" ${_prepPlanDraft.steps.length >= 3 ? 'disabled' : ''}>
                                <i class="fas fa-plus"></i> Добавить шаг
                            </button>
                        </div>
                        <div id="ppSteps"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="document.getElementById('prepPlanModal').remove()">Отмена</button>
                    <button class="btn btn-primary" onclick="savePrepPlan()"><i class="fas fa-save"></i> Сохранить</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
    renderPrepPlanSteps();
}

function renderPrepPlanSteps() {
    const box = document.getElementById('ppSteps');
    if (!box || !_prepPlanDraft) return;
    const group = _prepPlanDraft.group;
    const [course, semester] = group.split('-').map(Number);
    const lecs = _allLectures.filter(l => Number(l.course) === course && Number(l.semester) === semester).sort(naturalTitleSort);
    const acts = _allActivities.filter(a => Number(a.course) === course && Number(a.semester) === semester).sort(naturalTitleSort);

    box.innerHTML = _prepPlanDraft.steps.map((st, i) => {
        const isLec = st.type === 'lecture';
        const isAct = st.type === 'activity';
        const optionsHtml = isLec
            ? `<option value="">— выберите лекцию —</option>` + lecs.map(l => `<option value="${l.id}" ${Number(st.lecture_id) === Number(l.id) ? 'selected' : ''}>${escapeHtml(l.title)}</option>`).join('')
            : isAct
                ? `<option value="">— выберите активность —</option>` + acts.map(a => `<option value="${a.id}" ${Number(st.activity_id) === Number(a.id) ? 'selected' : ''}>${escapeHtml(a.title)}</option>`).join('')
                : '';
        return `
            <div class="prep-step-edit">
                <div class="flex items-center justify-between">
                    <div class="font-bold text-sm text-ink">Шаг ${i + 1}</div>
                    <button type="button" class="btn-icon" onclick="removePrepStep(${i})" title="Удалить шаг"><i class="fas fa-trash"></i></button>
                </div>
                <div class="prep-step-edit-row">
                    <div>
                        <label class="form-label">Тип</label>
                        <select class="form-select" onchange="updatePrepStep(${i}, 'type', this.value)">
                            <option value="lecture" ${isLec ? 'selected' : ''}>Лекция</option>
                            <option value="activity" ${isAct ? 'selected' : ''}>Активность</option>
                            <option value="custom" ${st.type === 'custom' ? 'selected' : ''}>Свой текст</option>
                            <option value="note" ${st.type === 'note' ? 'selected' : ''}>Заметка</option>
                        </select>
                    </div>
                    <div>
                        <label class="form-label">Действие (подпись)</label>
                        <input type="text" class="form-input" value="${escapeHtml(st.action || '')}" oninput="updatePrepStep(${i}, 'action', this.value)" />
                    </div>
                </div>
                ${(isLec || isAct) ? `
                    <div>
                        <label class="form-label">${isLec ? 'Лекция' : 'Активность'}</label>
                        <select class="form-select" onchange="updatePrepStepItem(${i}, this.value)">${optionsHtml}</select>
                    </div>` : ''}
                <div>
                    <label class="form-label">Название шага</label>
                    <input type="text" class="form-input" value="${escapeHtml(st.title || '')}" oninput="updatePrepStep(${i}, 'title', this.value)" />
                </div>
                <div>
                    <label class="form-label">Время</label>
                    <input type="text" class="form-input" placeholder="5 мин" value="${escapeHtml(st.time || '')}" oninput="updatePrepStep(${i}, 'time', this.value)" />
                </div>
            </div>`;
    }).join('');
}

function updatePrepStep(idx, field, value) {
    if (!_prepPlanDraft || !_prepPlanDraft.steps[idx]) return;
    const st = _prepPlanDraft.steps[idx];
    st[field] = value;
    if (field === 'type') {
        st.lecture_id = null;
        st.activity_id = null;
        if (value === 'lecture') st.action = 'Открыть страницу';
        else if (value === 'activity') st.action = 'Продолжить';
        else if (value === 'note') st.action = 'Добавить заметку';
        renderPrepPlanSteps();
    }
}

function updatePrepStepItem(idx, value) {
    if (!_prepPlanDraft || !_prepPlanDraft.steps[idx]) return;
    const st = _prepPlanDraft.steps[idx];
    if (st.type === 'lecture') {
        st.lecture_id = value ? Number(value) : null;
        const lec = _allLectures.find(l => Number(l.id) === Number(value));
        if (lec) st.title = lec.title;
    } else if (st.type === 'activity') {
        st.activity_id = value ? Number(value) : null;
        const act = _allActivities.find(a => Number(a.id) === Number(value));
        if (act) st.title = act.title;
    }
    renderPrepPlanSteps();
}

function addPrepStep() {
    if (!_prepPlanDraft || _prepPlanDraft.steps.length >= 3) return;
    _prepPlanDraft.steps.push({ type: 'lecture', lecture_id: null, activity_id: null, title: '', time: '', action: 'Открыть страницу' });
    renderPrepPlanSteps();
}

function removePrepStep(idx) {
    if (!_prepPlanDraft) return;
    _prepPlanDraft.steps.splice(idx, 1);
    if (!_prepPlanDraft.steps.length) {
        _prepPlanDraft.steps.push({ type: 'lecture', lecture_id: null, activity_id: null, title: '', time: '', action: 'Открыть страницу' });
    }
    renderPrepPlanSteps();
}

async function savePrepPlan() {
    if (!_prepPlanDraft) return;
    const title = document.getElementById('ppTitle')?.value.trim() || _prepPlanDraft.title;
    const date = document.getElementById('ppDate')?.value || '';
    const steps = _prepPlanDraft.steps.map(st => ({
        type: st.type || 'custom',
        lecture_id: st.lecture_id || null,
        activity_id: st.activity_id || null,
        title: st.title || '',
        time: st.time || '',
        action: st.action || 'Открыть'
    })).filter(st => st.title || st.lecture_id || st.activity_id);

    const res = await api('/api/teacher/prep-plan', {
        method: 'POST',
        body: JSON.stringify({ group: _prepPlanDraft.group, title, date, steps })
    });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось сохранить план');
        return;
    }
    document.getElementById('prepPlanModal')?.remove();
    alert('План сохранён');
}

// ============ ЗАПУСК ПРИЛОЖЕНИЯ ============
async function initApp() {
    injectCustomStyles();
    await checkAuth();
    render();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}