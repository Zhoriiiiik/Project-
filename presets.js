// presets.js
// Агрегатор: собирает лекции и активности из трёх файлов по группам.
// Сам ничего не хранит — только объединяет.
//
// Структура:
//   presets_3_1.js  → группа 3-1 (лекции + задания + тесты)
//   presets_3_2.js  → группа 3-2 (лекции + задания + тесты)
//   presets_4_1.js  → группа 4-1 (лекции + задания + тесты)

const p31 = require('./presets_3_1');
const p32 = require('./presets_3_2');
const p41 = require('./presets_4_1');

function withGroup(items, group) {
    return (Array.isArray(items) ? items : []).map(item => ({
        ...item,
        groups: [group]
    }));
}

module.exports = {
    lectures: [
        ...withGroup(p31.lectures, '3-1'),
        ...withGroup(p32.lectures, '3-2'),
        ...withGroup(p41.lectures, '4-1')
    ],
    activities: [
        ...withGroup(p31.activities, '3-1'),
        ...withGroup(p32.activities, '3-2'),
        ...withGroup(p41.activities, '4-1')
    ]
};