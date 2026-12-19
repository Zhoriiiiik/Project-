// presets.js
// Источник правды по лекциям и активностям.
// При старте server.js синхронизирует эти данные с БД (upsert).

module.exports = {
    lectures: [
        // ===================== ГРУППА 3.1 =====================
        { key: 'lec_3_1_1',  groups: ['3-1'], title: '1. История криптологии', content: '', file_name: '3_1_1.pdf' },
        { key: 'lec_3_1_2',  groups: ['3-1'], title: '2. Коммуникации и угрозы', content: '', file_name: '3_1_2.pdf' },
        { key: 'lec_3_1_3',  groups: ['3-1'], title: '3. Криптосистема', content: '', file_name: '3_1_3.pdf' },
        { key: 'lec_3_1_4',  groups: ['3-1'], title: '4. Алфавит', content: '', file_name: '3_1_4.pdf' },
        { key: 'lec_3_1_5',  groups: ['3-1'], title: '5. Шифр сдвига', content: '', file_name: '3_1_5.pdf' },
        { key: 'lec_3_1_6',  groups: ['3-1'], title: '6. Аффинный шифр', content: '', file_name: '3_1_6.pdf' },
        { key: 'lec_3_1_7',  groups: ['3-1'], title: '7. Шифр простой замены', content: '', file_name: '3_1_7.pdf' },
        { key: 'lec_3_1_8',  groups: ['3-1'], title: '8. Шифр Хилла', content: '', file_name: '3_1_8.pdf' },
        { key: 'lec_3_1_9',  groups: ['3-1'], title: '9. Шифр перестановки', content: '', file_name: '3_1_9.pdf' },
        { key: 'lec_3_1_10', groups: ['3-1'], title: '10. Шифр Виженера', content: '', file_name: '3_1_10.pdf' },
        { key: 'lec_3_1_11', groups: ['3-1'], title: '11. Атаки', content: '', file_name: '3_1_11.pdf' },
        { key: 'lec_3_1_12', groups: ['3-1'], title: '12. Частотные атаки', content: '', file_name: '3_1_12.pdf' },
        { key: 'lec_3_1_13', groups: ['3-1'], title: '13. Криптоанализ шифра Виженера', content: '', file_name: '3_1_13.pdf' },
        { key: 'lec_3_1_14', groups: ['3-1'], title: '14. Модель противника', content: '', file_name: '3_1_14.pdf' },
        { key: 'lec_3_1_15', groups: ['3-1'], title: '15. Совершенная криптосистема', content: '', file_name: '3_1_15.pdf' },
        { key: 'lec_3_1_16', groups: ['3-1'], title: '16. Энтропия', content: '', file_name: '3_1_16.pdf' },
        { key: 'lec_3_1_17', groups: ['3-1'], title: '17. Расстояние единственности', content: '', file_name: '3_1_17.pdf' },
        { key: 'lec_3_1_18', groups: ['3-1'], title: '18. Конечные поля', content: '', file_name: '3_1_18.pdf' },
        { key: 'lec_3_1_19', groups: ['3-1'], title: '19. Многочлены', content: '', file_name: '3_1_19.pdf' },
        { key: 'lec_3_1_20', groups: ['3-1'], title: '20. Поля из pn элементов', content: '', file_name: '3_1_20.pdf' },
        { key: 'lec_3_1_21', groups: ['3-1'], title: '21. Подгруппы', content: '', file_name: '3_1_21.pdf' },
        { key: 'lec_3_1_22', groups: ['3-1'], title: '22. Подполя и расширения полей', content: '', file_name: '3_1_22.pdf' },
        { key: 'lec_3_1_23', groups: ['3-1'], title: '23. Характеристика поля', content: '', file_name: '3_1_23.pdf' },
        { key: 'lec_3_1_24', groups: ['3-1'], title: '24. Лемма о степени суммы и разности', content: '', file_name: '3_1_24.pdf' },
        { key: 'lec_3_1_25', groups: ['3-1'], title: '25. Мультипликативная группа', content: '', file_name: '3_1_25.pdf' },
        { key: 'lec_3_1_26', groups: ['3-1'], title: '26. Функция "след"', content: '', file_name: '3_1_26.pdf' },
        { key: 'lec_3_1_27', groups: ['3-1'], title: '27. Блочно-итерационные криптосистемы', content: '', file_name: '3_1_27.pdf' },
        { key: 'lec_3_1_28', groups: ['3-1'], title: '28. Представления двоичных слов', content: '', file_name: '3_1_28.pdf' },
        { key: 'lec_3_1_29', groups: ['3-1'], title: '29. SP-криптосистемы', content: '', file_name: '3_1_29.pdf' },
        { key: 'lec_3_1_30', groups: ['3-1'], title: '30. τ-инволютивные подстановки', content: '', file_name: '3_1_30.pdf' },
        { key: 'lec_3_1_31', groups: ['3-1'], title: '31. Криптосистемы Фейстеля', content: '', file_name: '3_1_31.pdf' },
        { key: 'lec_3_1_32', groups: ['3-1'], title: '32. AES', content: '', file_name: '3_1_32.pdf' },
        { key: 'lec_3_1_33', groups: ['3-1'], title: '33. Инверсные S-блоки', content: '', file_name: '3_1_33.pdf' },
        { key: 'lec_3_1_34', groups: ['3-1'], title: '34. Базовая атака', content: '', file_name: '3_1_34.pdf' },
        { key: 'lec_3_1_35', groups: ['3-1'], title: '35. Простые соотношения', content: '', file_name: '3_1_35.pdf' },
        { key: 'lec_3_1_36', groups: ['3-1'], title: '36. Баланс "время – память"', content: '', file_name: '3_1_36.pdf' },
        { key: 'lec_3_1_37', groups: ['3-1'], title: '37. Разностная атака', content: '', file_name: '3_1_37.pdf' },
        { key: 'lec_3_1_38', groups: ['3-1'], title: '38. Режим простой замены', content: '', file_name: '3_1_38.pdf' },
        { key: 'lec_3_1_39', groups: ['3-1'], title: '39. Режимы шифрования', content: '', file_name: '3_1_39.pdf' },
        { key: 'lec_3_1_40', groups: ['3-1'], title: '40. Имитозащита', content: '', file_name: '3_1_40.pdf' },
        { key: 'lec_3_1_41', groups: ['3-1'], title: '41. Поточные криптосистемы', content: '', file_name: '3_1_41.pdf' },
        { key: 'lec_3_1_42', groups: ['3-1'], title: '42. Конечные автоматы', content: '', file_name: '3_1_42.pdf' },
        { key: 'lec_3_1_43', groups: ['3-1'], title: '43. РСЛОС', content: '', file_name: '3_1_43.pdf' },
        { key: 'lec_3_1_44', groups: ['3-1'], title: '44. РСЛОС и функция "след"', content: '', file_name: '3_1_44.pdf' },
        { key: 'lec_3_1_45', groups: ['3-1'], title: '45. Период л.р.п.', content: '', file_name: '3_1_45.pdf' },
        { key: 'lec_3_1_46', groups: ['3-1'], title: '46. Порядок многочлена', content: '', file_name: '3_1_46.pdf' },
        { key: 'lec_3_1_47', groups: ['3-1'], title: '47. Постулаты Голомба', content: '', file_name: '3_1_47.pdf' },
        { key: 'lec_3_1_48', groups: ['3-1'], title: '48. Генераторы на базе РСЛОС', content: '', file_name: '3_1_48.pdf' },

        // ===================== ГРУППА 3.2 =====================
        { key: 'lec_3_2_1',  groups: ['3-2'], title: '1. Протокол', content: '', file_name: '3_2_1.pdf' },
        { key: 'lec_3_2_2',  groups: ['3-2'], title: '2. "Противник посередине"', content: '', file_name: '3_2_2.pdf' },
        { key: 'lec_3_2_3',  groups: ['3-2'], title: '3. Реализация протокола', content: '', file_name: '3_2_3.pdf' },
        { key: 'lec_3_2_4',  groups: ['3-2'], title: '4. Вычислительные задачи', content: '', file_name: '3_2_4.pdf' },
        { key: 'lec_3_2_5',  groups: ['3-2'], title: '5. Машина Тьюринга', content: '', file_name: '3_2_5.pdf' },
        { key: 'lec_3_2_6',  groups: ['3-2'], title: '6. Разрешимые и неразрешимые задачи', content: '', file_name: '3_2_6.pdf' },
        { key: 'lec_3_2_7',  groups: ['3-2'], title: '7. Ресурсы', content: '', file_name: '3_2_7.pdf' },
        { key: 'lec_3_2_8',  groups: ['3-2'], title: '8. Вероятностные машины', content: '', file_name: '3_2_8.pdf' },
        { key: 'lec_3_2_9',  groups: ['3-2'], title: '9. Алгоритмы Лас-Вегас и Монте-Карло', content: '', file_name: '3_2_9.pdf' },
        { key: 'lec_3_2_10', groups: ['3-2'], title: '10. Сложностные классы', content: '', file_name: '3_2_10.pdf' },
        { key: 'lec_3_2_11', groups: ['3-2'], title: '11. Язык PRIMES', content: '', file_name: '3_2_11.pdf' },
        { key: 'lec_3_2_12', groups: ['3-2'], title: '12. Односторонние функции', content: '', file_name: '3_2_12.pdf' },
        { key: 'lec_3_2_13', groups: ['3-2'], title: '13. Функции с лазейкой', content: '', file_name: '3_2_13.pdf' },
        { key: 'lec_3_2_14', groups: ['3-2'], title: '14. Шифрование с открытым ключом', content: '', file_name: '3_2_14.pdf' },
        { key: 'lec_3_2_15', groups: ['3-2'], title: '15. Системы ЭЦП', content: '', file_name: '3_2_15.pdf' },
        { key: 'lec_3_2_16', groups: ['3-2'], title: '16. Сертификаты открытых ключей', content: '', file_name: '3_2_16.pdf' },
        { key: 'lec_3_2_17', groups: ['3-2'], title: '17. Инфраструктура открытых ключей', content: '', file_name: '3_2_17.pdf' },
        { key: 'lec_3_2_18', groups: ['3-2'], title: '18. Инфраструктура РБ', content: '', file_name: '3_2_18.pdf' },
        { key: 'lec_3_2_19', groups: ['3-2'], title: '19. Криптосистема RSA', content: '', file_name: '3_2_19.pdf' },
        { key: 'lec_3_2_20', groups: ['3-2'], title: '20. RSA и факторизация', content: '', file_name: '3_2_20.pdf' },
        { key: 'lec_3_2_21', groups: ['3-2'], title: '21. Арифметика больших чисел', content: '', file_name: '3_2_21.pdf' },
        { key: 'lec_3_2_22', groups: ['3-2'], title: '22. Алгоритм Евклида', content: '', file_name: '3_2_22.pdf' },
        { key: 'lec_3_2_23', groups: ['3-2'], title: '23. Расширенный алгоритм Евклида', content: '', file_name: '3_2_23.pdf' },
        { key: 'lec_3_2_24', groups: ['3-2'], title: '24. Возведение в степень', content: '', file_name: '3_2_24.pdf' },
        { key: 'lec_3_2_25', groups: ['3-2'], title: '25. Китайская система сравнений', content: '', file_name: '3_2_25.pdf' },
        { key: 'lec_3_2_26', groups: ['3-2'], title: '26. Оптимизация RSA', content: '', file_name: '3_2_26.pdf' },
        { key: 'lec_3_2_27', groups: ['3-2'], title: '27. Генерация простых', content: '', file_name: '3_2_27.pdf' },
        { key: 'lec_3_2_28', groups: ['3-2'], title: '28. Распределение простых', content: '', file_name: '3_2_28.pdf' },
        { key: 'lec_3_2_29', groups: ['3-2'], title: '29. Тест Ферма', content: '', file_name: '3_2_29.pdf' },
        { key: 'lec_3_2_30', groups: ['3-2'], title: '30. Тест Рабина – Миллера', content: '', file_name: '3_2_30.pdf' },
        { key: 'lec_3_2_31', groups: ['3-2'], title: '31. Построение простых', content: '', file_name: '3_2_31.pdf' },
        { key: 'lec_3_2_32', groups: ['3-2'], title: '32. Определение и использование', content: '', file_name: '3_2_32.pdf' },
        { key: 'lec_3_2_33', groups: ['3-2'], title: '33. Задачи криптоанализа', content: '', file_name: '3_2_33.pdf' },
        { key: 'lec_3_2_34', groups: ['3-2'], title: '34. Блочно-итерационные функции', content: '', file_name: '3_2_34.pdf' },
        { key: 'lec_3_2_35', groups: ['3-2'], title: '35. Конструкция Дамгарда', content: '', file_name: '3_2_35.pdf' },
        { key: 'lec_3_2_36', groups: ['3-2'], title: '36. Базовая атака', content: '', file_name: '3_2_36.pdf' },
        { key: 'lec_3_2_37', groups: ['3-2'], title: '37. Модифицированная атака', content: '', file_name: '3_2_37.pdf' },
        { key: 'lec_3_2_38', groups: ['3-2'], title: '38. Алгоритм Брента', content: '', file_name: '3_2_38.pdf' },
        { key: 'lec_3_2_39', groups: ['3-2'], title: '39. ЭЦП ЭльГамаля', content: '', file_name: '3_2_39.pdf' },
        { key: 'lec_3_2_40', groups: ['3-2'], title: '40. Стойкость ЭЦП ЭльГамаля', content: '', file_name: '3_2_40.pdf' },
        { key: 'lec_3_2_41', groups: ['3-2'], title: '41. Модификации ЭЦП ЭльГамаля', content: '', file_name: '3_2_41.pdf' },
        { key: 'lec_3_2_42', groups: ['3-2'], title: '42. Метод Монтгомери', content: '', file_name: '3_2_42.pdf' },
        { key: 'lec_3_2_43', groups: ['3-2'], title: '43. ЭЦП Шнорра', content: '', file_name: '3_2_43.pdf' },
        { key: 'lec_3_2_44', groups: ['3-2'], title: '44. СТБ 1176.2-99', content: '', file_name: '3_2_44.pdf' },
        { key: 'lec_3_2_45', groups: ['3-2'], title: '45. Задача факторизации', content: '', file_name: '3_2_45.pdf' },
        { key: 'lec_3_2_46', groups: ['3-2'], title: '46. Алгоритм p – 1', content: '', file_name: '3_2_46.pdf' },
        { key: 'lec_3_2_47', groups: ['3-2'], title: '47. ρ-метод', content: '', file_name: '3_2_47.pdf' },
        { key: 'lec_3_2_48', groups: ['3-2'], title: '48. Выбор модуля RSA', content: '', file_name: '3_2_48.pdf' },
        { key: 'lec_3_2_49', groups: ['3-2'], title: '49. Метод больших-малых шагов', content: '', file_name: '3_2_49.pdf' },
        { key: 'lec_3_2_50', groups: ['3-2'], title: '50. ρ-метод', content: '', file_name: '3_2_50.pdf' },
        { key: 'lec_3_2_51', groups: ['3-2'], title: '51. Метод Поллига – Хеллмана', content: '', file_name: '3_2_51.pdf' },
        { key: 'lec_3_2_52', groups: ['3-2'], title: '52. λ-метод', content: '', file_name: '3_2_52.pdf' },

        // ===================== ГРУППА 4.1 =====================
        { key: 'lec_4_1_1',  groups: ['4-1'], title: '1. Эллиптические кривые: основные понятия', content: '', file_name: '4_1_1.pdf' },
        { key: 'lec_4_1_2',  groups: ['4-1'], title: '2. Эллиптические кривые: дискриминант', content: '', file_name: '4_1_2.pdf' },
        { key: 'lec_4_1_3',  groups: ['4-1'], title: '3. Сложение точек ЭК', content: '', file_name: '4_1_3.pdf' },
        { key: 'lec_4_1_4',  groups: ['4-1'], title: '4. Группа точек ЭК', content: '', file_name: '4_1_4.pdf' },
        { key: 'lec_4_1_5',  groups: ['4-1'], title: '5. Задача дискретного логарифмирования на ЭК', content: '', file_name: '4_1_5.pdf' },
        { key: 'lec_4_1_6',  groups: ['4-1'], title: '6. Протокол Шнорра', content: '', file_name: '4_1_6.pdf' },
        { key: 'lec_4_1_7',  groups: ['4-1'], title: '7. Неинтерактивный протокол Шнорра', content: '', file_name: '4_1_7.pdf' },
        { key: 'lec_4_1_8',  groups: ['4-1'], title: '8. Протокол Шнорра на гомоморфизмах', content: '', file_name: '4_1_8.pdf' },
        { key: 'lec_4_1_9',  groups: ['4-1'], title: '9. AND- и OR-композиции', content: '', file_name: '4_1_9.pdf' },
        { key: 'lec_4_1_10', groups: ['4-1'], title: '10. Шифрование ЭльГамаля и доказательства, с ним связанные', content: '', file_name: '4_1_10.pdf' },
        { key: 'lec_4_1_11', groups: ['4-1'], title: '11. Свойства протоколов ZKP (полнота, корректность, нулевое разглашение)', content: '', file_name: '4_1_11.pdf' },
        { key: 'lec_4_1_12', groups: ['4-1'], title: '12. Электронное голосование: концепция и свойства', content: '', file_name: '4_1_12.pdf' },
        { key: 'lec_4_1_13', groups: ['4-1'], title: '13. Электронное голосование: схемы построения', content: '', file_name: '4_1_13.pdf' },
        { key: 'lec_4_1_14', groups: ['4-1'], title: '14. Слепая подпись', content: '', file_name: '4_1_14.pdf' },
        { key: 'lec_4_1_15', groups: ['4-1'], title: '15. Криптографическое перемешивание', content: '', file_name: '4_1_15.pdf' },
        { key: 'lec_4_1_16', groups: ['4-1'], title: '16. Криптосистема Пэйе', content: '', file_name: '4_1_16.pdf' },
        { key: 'lec_4_1_17', groups: ['4-1'], title: '17. Протокол Диффи — Хеллмана на ЭК', content: '', file_name: '4_1_17.pdf' },
        { key: 'lec_4_1_18', groups: ['4-1'], title: '18. Протокол Диффи — Хеллмана с сертификатами', content: '', file_name: '4_1_18.pdf' },
        { key: 'lec_4_1_19', groups: ['4-1'], title: '19. Протоколы MTI', content: '', file_name: '4_1_19.pdf' },
        { key: 'lec_4_1_20', groups: ['4-1'], title: '20. Защита от «чтения назад»', content: '', file_name: '4_1_20.pdf' },
        { key: 'lec_4_1_21', groups: ['4-1'], title: '21. Атака «малая подгруппа»', content: '', file_name: '4_1_21.pdf' },
        { key: 'lec_4_1_22', groups: ['4-1'], title: '22. Подтверждение общего ключа и аутентификация', content: '', file_name: '4_1_22.pdf' },
        { key: 'lec_4_1_23', groups: ['4-1'], title: '23. Атака «ошибочное разделение ключа»', content: '', file_name: '4_1_23.pdf' },
        { key: 'lec_4_1_24', groups: ['4-1'], title: '24. Протокол MQV', content: '', file_name: '4_1_24.pdf' },
        { key: 'lec_4_1_25', groups: ['4-1'], title: '25. Протокол STS', content: '', file_name: '4_1_25.pdf' },
        { key: 'lec_4_1_26', groups: ['4-1'], title: '26. Протоколы PAKE', content: '', file_name: '4_1_26.pdf' },
        { key: 'lec_4_1_27', groups: ['4-1'], title: '27. TLS 1.2: схема (субпротоколы, сообщения)', content: '', file_name: '4_1_27.pdf' },
        { key: 'lec_4_1_28', groups: ['4-1'], title: '28. TLS 1.2: формирование общего ключа', content: '', file_name: '4_1_28.pdf' },
        { key: 'lec_4_1_29', groups: ['4-1'], title: '29. Атака «тройное рукопожатие»', content: '', file_name: '4_1_29.pdf' },
        { key: 'lec_4_1_30', groups: ['4-1'], title: '30. TLS 1.3', content: '', file_name: '4_1_30.pdf' },
        { key: 'lec_4_1_31', groups: ['4-1'], title: '31. Идентификационное шифрование: концепция', content: '', file_name: '4_1_31.pdf' },
        { key: 'lec_4_1_32', groups: ['4-1'], title: '32. Биллинейные отображения', content: '', file_name: '4_1_32.pdf' },
        { key: 'lec_4_1_33', groups: ['4-1'], title: '33. Криптосистема Боне — Франклина', content: '', file_name: '4_1_33.pdf' },
        { key: 'lec_4_1_34', groups: ['4-1'], title: '34. Византийское соглашение', content: '', file_name: '4_1_34.pdf' },
        { key: 'lec_4_1_35', groups: ['4-1'], title: '35. Блокчейн-системы', content: '', file_name: '4_1_35.pdf' }
    ],

    activities: [
        // ===================== ГРУППА 3.1 =====================
        // Задания 5 и 15 исключены — ответов нет.
        {
            key: 'task_3_1_1',
            groups: ['3-1'],
            type: 'custom',
            title: '1. Последовательность',
            description: 'Введите одно число — следующее в последовательности.',
            xp: 10,
            file_name: 'з3_1_1.pdf',
            correct_answer: '42'
        },
        {
            key: 'task_3_1_2',
            groups: ['3-1'],
            type: 'custom',
            title: '2. ROT13',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_2.pdf',
            correct_answer: 'FAMCS{FamcsIsTheBestFaculty!!!}'
        },
        {
            key: 'task_3_1_3',
            groups: ['3-1'],
            type: 'custom',
            title: '3. Base64',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_3.pdf',
            correct_answer: 'FAMCS{3nc0d1ngMast3r}'
        },
        {
            key: 'task_3_1_4',
            groups: ['3-1'],
            type: 'custom',
            title: '4. ASCII',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_4.pdf',
            correct_answer: 'crypto{ASCII_pr1nt4bl3}'
        },
        {
            key: 'task_3_1_6',
            groups: ['3-1'],
            type: 'custom',
            title: '6. Hex',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_6.pdf',
            correct_answer: 'crypto{You_will_be_working_with_hex_strings_a_lot}'
        },
        {
            key: 'task_3_1_7',
            groups: ['3-1'],
            type: 'custom',
            title: '7. Base16',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_7.pdf',
            correct_answer: 'crypto{3nc0d1n6_4ll_7h3_w4y_d0wn}'
        },
        {
            key: 'task_3_1_8',
            groups: ['3-1'],
            type: 'custom',
            title: '8. Hex-дамп',
            description: 'Введите фамилию и имя автора через один пробел (не псевдоним).',
            xp: 10,
            file_name: 'з3_1_8.pdf',
            correct_answer: 'Бланкеншип Ллойд'
        },
        {
            key: 'task_3_1_9',
            groups: ['3-1'],
            type: 'custom',
            title: '9. UUencode',
            description: 'Введите имя и фамилию автора через один пробел.',
            xp: 10,
            file_name: 'з3_1_9.pdf',
            correct_answer: 'Брюс Шнайер'
        },
        {
            key: 'task_3_1_10',
            groups: ['3-1'],
            type: 'custom',
            title: '10. Функция Эйлера',
            description: 'Введите число N.',
            xp: 10,
            file_name: 'з3_1_10.pdf',
            correct_answer: '143'
        },
        {
            key: 'task_3_1_11',
            groups: ['3-1'],
            type: 'custom',
            title: '11. Base64-цитата',
            description: 'Введите имя и фамилию автора цитаты английскими буквами через один пробел.',
            xp: 10,
            file_name: 'з3_1_11.pdf',
            correct_answer: 'Gabriel Garcia'
        },
        {
            key: 'task_3_1_12',
            groups: ['3-1'],
            type: 'custom',
            title: '12. Код от сейфа',
            description: 'Введите код от сейфа (только цифры, без пробелов).',
            xp: 10,
            file_name: 'з3_1_12.pdf',
            correct_answer: '24022022'
        },
        {
            key: 'task_3_1_13',
            groups: ['3-1'],
            type: 'custom',
            title: '13. Замки и ключи',
            description: 'Введите два числа через один пробел: сначала количество замков, затем количество ключей.',
            xp: 10,
            file_name: 'з3_1_13.pdf',
            correct_answer: '166509721602 4329252761652'
        },
        {
            key: 'task_3_1_14',
            groups: ['3-1'],
            type: 'custom',
            title: '14. Флаг из хэшей',
            description: 'Введите флаг полностью, включая фигурные скобки.',
            xp: 10,
            file_name: 'з3_1_14.pdf',
            correct_answer: 'FAMCS{youiswinner_takeanuberforyourmom}'
        },
        {
            key: 'task_3_1_16',
            groups: ['3-1'],
            type: 'custom',
            title: '16. Название произведения',
            description: 'Введите название произведения.',
            xp: 10,
            file_name: 'з3_1_16.pdf',
            correct_answer: 'Чарли и шоколадная фабрика'
        },
        {
            key: 'task_3_1_17',
            groups: ['3-1'],
            type: 'custom',
            title: '17. Автор цитаты',
            description: 'Введите фразу полностью.',
            xp: 10,
            file_name: 'з3_1_17.pdf',
            correct_answer: 'Be yourself everyone else is already taken'
        },

        // ===================== ГРУППА 3.2 =====================
        {
            key: 'task_3_2_1',
            groups: ['3-2'],
            type: 'custom',
            title: '1. Шифр простой замены',
            description: 'Введите расшифрованное сообщение заглавными буквами через один пробел, без знаков препинания.',
            xp: 10,
            file_name: 'з3_2_1.pdf',
            correct_answer: 'КЛОД ШЕННОН ДОКАЗАЛ ЧТО ЛЮБУЮ ИНФОРМАЦИЮ МОЖНО ИЗМЕРИТЬ В БИТАХ И ПЕРЕДАВАТЬ БЕЗ ОШИБОК ОН МАТЕМАТИЧЕСКИ ОПРЕДЕЛИЛ ПОНЯТИЕ ЭНТРОПИИ И ЗАЛОЖИЛ ОСНОВЫ КРИПТОГРАФИИ'
        },
        {
            key: 'task_3_2_2',
            groups: ['3-2'],
            type: 'custom',
            title: '2. Кофе и молоко',
            description: 'Введите одно слово — ответ на вопрос.',
            xp: 10,
            file_name: 'з3_2_2.pdf',
            correct_answer: 'Одинаково'
        },
        {
            key: 'task_3_2_3',
            groups: ['3-2'],
            type: 'custom',
            title: '3. Хэш пароля',
            description: 'Введите найденный пароль.',
            xp: 10,
            file_name: 'з3_2_3.pdf',
            correct_answer: 'password123'
        },

        // ===================== ГРУППА 4.1 =====================
        {
            key: 'task_4_1_1',
            groups: ['4-1'],
            type: 'custom',
            title: '1. Яблоко, банан, ананас',
            description: 'Введите три числа через один пробел в порядке: яблоко, банан, ананас.',
            xp: 10,
            file_name: 'з4_1_1.pdf',
            correct_answer: '154476802108746166441951315019919837485664325669565431700026634898253202035277999 36875131794129999827197811565225474825492979968971970996283137471637224634055579 4373612677928697257861252602371390152816537558161613618621437993378423467772036'
        },

        // ===================== ТЕСТЫ К ЛЕКЦИЯМ 3.1 =====================

        // ---------- Тест к лекции 1: История ----------
        {
            key: 'test_3_1_1',
            groups: ['3-1'],
            type: 'test',
            title: 'Тест: 1. История криптологии',
            description: 'Выберите один правильный вариант в каждом вопросе.',
            xp: 15,
            file_name: null,
            questions: [
                {
                    text: 'От какого греческого словосочетания произошло название криптографии?',
                    question_type: 'choice',
                    options: [
                        'От латинского «secretus»',
                        'От греческого «криптос логос» (тайное слово)',
                        'От французского «chiffre»',
                        'От немецкого «Geheimnis»'
                    ],
                    correct: 1
                },
                {
                    text: 'На какие две дисциплины условно делится криптология?',
                    question_type: 'choice',
                    options: [
                        'Криптография и стеганография',
                        'Криптография и криптоанализ',
                        'Алгебра и теория чисел',
                        'Кодирование и декодирование'
                    ],
                    correct: 1
                },
                {
                    text: 'Кто разрабатывает системы защиты информации?',
                    question_type: 'choice',
                    options: [
                        'Криптоаналитики',
                        'Криптографы',
                        'Инженеры связи',
                        'Военные дипломаты'
                    ],
                    correct: 1
                },
                {
                    text: 'К какому периоду относится докомпьютерная криптология?',
                    question_type: 'choice',
                    options: [
                        '≤ 1949',
                        '1949–1976',
                        '≥ 1976',
                        'до 1917'
                    ],
                    correct: 0
                },
                {
                    text: 'Что является легендарной историей докомпьютерного этапа криптологии?',
                    question_type: 'choice',
                    options: [
                        'Криптоанализ немецкой шифровальной машины Энигма',
                        'Изобретение системы RSA',
                        'Работа К. Шеннона',
                        'Работа У. Диффи и М. Хеллмана'
                    ],
                    correct: 0
                },
                {
                    text: 'С какого года начинается этап секретной криптологии?',
                    question_type: 'choice',
                    options: [
                        '1949',
                        '1976',
                        '1945',
                        '1950'
                    ],
                    correct: 0
                },
                {
                    text: 'Какая работа положила начало секретной криптологии?',
                    question_type: 'choice',
                    options: [
                        '«Новые направления в криптографии»',
                        '«Теория связи в секретных системах»',
                        '«Трактат о шифрах и тайнописи»',
                        '«Математическая теория связи»'
                    ],
                    correct: 1
                },
                {
                    text: 'Кто были основными потребителями криптологии на этапе секретной криптологии?',
                    question_type: 'choice',
                    options: [
                        'Все пользователи Интернета',
                        'Дипломатические и военные организации',
                        'Только банки',
                        'Студенты и преподаватели'
                    ],
                    correct: 1
                },
                {
                    text: 'С какого года начинается этап открытой криптологии?',
                    question_type: 'choice',
                    options: [
                        '1949',
                        '1976',
                        '1991',
                        '2000'
                    ],
                    correct: 1
                },
                {
                    text: 'Какая работа положила начало открытой криптологии?',
                    question_type: 'choice',
                    options: [
                        '«Новые направления в криптографии»',
                        '«Теория связи в секретных системах»',
                        '«Трактат о шифрах и тайнописи»',
                        '«Прикладная криптография»'
                    ],
                    correct: 0
                },
                {
                    text: 'Чем гордился английский математик Харди в начале XX века?',
                    question_type: 'choice',
                    options: [
                        'Применением теории чисел на практике',
                        'Тем, что его наука — теория чисел — никогда не будет использоваться в практических целях',
                        'Созданием первых шифров',
                        'Развитием криптоанализа'
                    ],
                    correct: 1
                },
                {
                    text: 'Что из перечисленного НЕ упоминается в лекции как используемое в современных криптографических системах?',
                    question_type: 'choice',
                    options: [
                        'Теорема Эйлера',
                        'Закон квадратичной взаимности Гаусса',
                        'Закон Архимеда',
                        'Спаривания Вейля'
                    ],
                    correct: 2
                },
                {
                    text: 'На чём строятся современные криптографические системы в «цифровом мире»?',
                    question_type: 'choice',
                    options: [
                        'На законах физики',
                        'На законах математики',
                        'На законах химии',
                        'На эмпирических правилах'
                    ],
                    correct: 1
                }
            ]
        },

        // ---------- Тест к лекции 2: Коммуникации и угрозы ----------
        {
            key: 'test_3_1_2',
            groups: ['3-1'],
            type: 'test',
            title: 'Тест: 2. Коммуникации и угрозы',
            description: 'Выберите один правильный вариант в каждом вопросе.',
            xp: 15,
            file_name: null,
            questions: [
                {
                    text: 'Кто являются абонентами в базовой модели обмена сообщениями?',
                    question_type: 'choice',
                    options: [
                        'Алиса и Боб',
                        'Алиса и Трент',
                        'Боб и Виктор',
                        'Трент и Виктор'
                    ],
                    correct: 0
                },
                {
                    text: 'Что обозначает Σ^n?',
                    question_type: 'choice',
                    options: [
                        'Множество всех слов длины n в алфавите Σ',
                        'Множество всех слов конечной длины',
                        'Множество всех сверхслов',
                        'Пустое слово'
                    ],
                    correct: 0
                },
                {
                    text: 'Что обозначает Σ*?',
                    question_type: 'choice',
                    options: [
                        'Множество слов длины n',
                        'Множество всех слов конечной длины (включая пустое слово)',
                        'Множество сверхслов',
                        'Множество слов из одного символа'
                    ],
                    correct: 1
                },
                {
                    text: 'Что обозначает Σ∞?',
                    question_type: 'choice',
                    options: [
                        'Множество слов длины n',
                        'Множество всех конечных слов',
                        'Множество всех сверхслов (слов бесконечной длины)',
                        'Пустое множество'
                    ],
                    correct: 2
                },
                {
                    text: 'Какая операция задаётся на Σ*?',
                    question_type: 'choice',
                    options: [
                        'Конкатенация',
                        'Сложение',
                        'Умножение',
                        'Инверсия'
                    ],
                    correct: 0
                },
                {
                    text: 'Что такое моноид?',
                    question_type: 'choice',
                    options: [
                        'Множество с бинарной ассоциативной операцией и единичным элементом',
                        'Множество с обратимыми элементами',
                        'Множество с коммутативной операцией',
                        'Кольцо с единицей'
                    ],
                    correct: 0
                },
                {
                    text: 'Кем является Виктор в модели открытого канала передачи сообщений?',
                    question_type: 'choice',
                    options: [
                        'Доверенной стороной',
                        'Злоумышленником',
                        'Получателем сообщений',
                        'Отправителем сообщений'
                    ],
                    correct: 1
                },
                {
                    text: 'Нарушение какого свойства влечёт перехват сообщений?',
                    question_type: 'choice',
                    options: [
                        'Целостности',
                        'Конфиденциальности',
                        'Доступности',
                        'Авторства'
                    ],
                    correct: 1
                },
                {
                    text: 'Нарушение какого свойства влечёт модификация сообщений?',
                    question_type: 'choice',
                    options: [
                        'Целостности',
                        'Конфиденциальности',
                        'Доступности',
                        'Анонимности'
                    ],
                    correct: 0
                },
                {
                    text: 'Что нарушает фальсификация сообщений?',
                    question_type: 'choice',
                    options: [
                        'Доступность',
                        'Конфиденциальность',
                        'Подделку авторства',
                        'Скорость передачи'
                    ],
                    correct: 2
                },
                {
                    text: 'Что нарушает прерывание передачи сообщений?',
                    question_type: 'choice',
                    options: [
                        'Доступность (denial of service)',
                        'Целостность',
                        'Конфиденциальность',
                        'Авторство'
                    ],
                    correct: 0
                },
                {
                    text: 'К какому классу решений относится ограничение физического доступа к каналу?',
                    question_type: 'choice',
                    options: [
                        'Организационное',
                        'Инженерное',
                        'Стеганографическое',
                        'Криптографическое'
                    ],
                    correct: 0
                },
                {
                    text: 'К какому классу решений относится использование квантового канала?',
                    question_type: 'choice',
                    options: [
                        'Организационное',
                        'Инженерное',
                        'Стеганографическое',
                        'Криптографическое'
                    ],
                    correct: 1
                },
                {
                    text: 'Что обеспечивает криптографическое решение угроз?',
                    question_type: 'choice',
                    options: [
                        'Только высокую скорость передачи',
                        'Конфиденциальность, целостность и авторство сообщений',
                        'Только доступность',
                        'Физическую защиту канала связи'
                    ],
                    correct: 1
                }
            ]
        },

        // ---------- Тест к лекции 3: Криптосистема ----------
        {
            key: 'test_3_1_3',
            groups: ['3-1'],
            type: 'test',
            title: 'Тест: 3. Криптосистема',
            description: 'Выберите один правильный вариант в каждом вопросе.',
            xp: 15,
            file_name: null,
            questions: [
                {
                    text: 'Из скольких элементов состоит задание криптосистемы?',
                    question_type: 'choice',
                    options: [
                        'Из пяти (пятёрка)',
                        'Из трёх',
                        'Из четырёх',
                        'Из шести'
                    ],
                    correct: 0
                },
                {
                    text: 'Что обозначает K в определении криптосистемы?',
                    question_type: 'choice',
                    options: [
                        'Множество ключей (секретных параметров)',
                        'Множество открытых текстов',
                        'Множество шифртекстов',
                        'Множество подстановок'
                    ],
                    correct: 0
                },
                {
                    text: 'Что обозначает X в определении криптосистемы?',
                    question_type: 'choice',
                    options: [
                        'Множество ключей',
                        'Множество открытых текстов',
                        'Множество шифртекстов',
                        'Группа подстановок'
                    ],
                    correct: 1
                },
                {
                    text: 'Что обозначает Y в определении криптосистемы?',
                    question_type: 'choice',
                    options: [
                        'Множество ключей',
                        'Множество открытых текстов',
                        'Множество шифртекстов',
                        'Множество подстановок'
                    ],
                    correct: 2
                },
                {
                    text: 'Какое ограничение означает однозначность расшифрования?',
                    question_type: 'choice',
                    options: [
                        'D_K(E_K(X)) = X для всех X ∈ X',
                        '∪_K E_K(X) = Y',
                        'E_K(D_K(Y)) = Y',
                        'X = Y'
                    ],
                    correct: 0
                },
                {
                    text: 'Какое ограничение означает реализуемость всех шифртекстов?',
                    question_type: 'choice',
                    options: [
                        'D_K(E_K(X)) = X',
                        '∪_K E_K(X) = Y',
                        '|X| = |Y|',
                        'K ∈ K'
                    ],
                    correct: 1
                },
                {
                    text: 'Как называется криптосистема, если дополнительно X = Y?',
                    question_type: 'choice',
                    options: [
                        'Эндоморфная',
                        'Симметричная',
                        'Асимметричная',
                        'Открытая'
                    ],
                    correct: 0
                },
                {
                    text: 'Кто ввёл определение эндоморфной криптосистемы?',
                    question_type: 'choice',
                    options: [
                        'Э. Кох',
                        'К. Шеннон',
                        'У. Диффи',
                        'М. Хеллман'
                    ],
                    correct: 1
                },
                {
                    text: 'Как называются биективные преобразования множества X?',
                    question_type: 'choice',
                    options: [
                        'Группа',
                        'Подстановка',
                        'Моноид',
                        'Кольцо'
                    ],
                    correct: 1
                },
                {
                    text: 'Что обозначает Perm(X)?',
                    question_type: 'choice',
                    options: [
                        'Множество открытых текстов',
                        'Множество всех подстановок на X',
                        'Множество ключей',
                        'Симметрическая группа шифртекстов'
                    ],
                    correct: 1
                },
                {
                    text: 'Как определяется композиция подстановок σ = σ₂ ∘ σ₁?',
                    question_type: 'choice',
                    options: [
                        'σ(X) = σ₁(σ₂(X))',
                        'σ(X) = σ₂(σ₁(X))',
                        'σ(X) = σ₁(X) + σ₂(X)',
                        'σ(X) = σ₁(X) * σ₂(X)'
                    ],
                    correct: 1
                },
                {
                    text: 'Как называется множество всех подстановок на X с операцией композиции?',
                    question_type: 'choice',
                    options: [
                        'Абелева группа',
                        'Симметрическая группа',
                        'Моноид без единицы',
                        'Кольцо подстановок'
                    ],
                    correct: 1
                },
                {
                    text: 'Какое условие добавляется к определению моноида, чтобы получить группу?',
                    question_type: 'choice',
                    options: [
                        'Наличие единицы',
                        'Ассоциативность',
                        'Для каждого a ∈ G существует обратный элемент a⁻¹',
                        'Дистрибутивность'
                    ],
                    correct: 2
                },
                {
                    text: 'Когда группа G называется абелевой?',
                    question_type: 'choice',
                    options: [
                        'Когда операция коммутативна',
                        'Когда есть обратные элементы',
                        'Когда есть единица',
                        'Когда операция ассоциативна'
                    ],
                    correct: 0
                },
                {
                    text: 'Кто является третьей доверенной стороной T в протоколе ЗАЩИЩЕННАЯ ПЕРЕДАЧА ДАННЫХ?',
                    question_type: 'choice',
                    options: [
                        'Виктор',
                        'Трент',
                        'Алиса',
                        'Боб'
                    ],
                    correct: 1
                },
                {
                    text: 'Чем отличаются сценарий 1 и сценарий 2 в протоколе защищённой передачи данных?',
                    question_type: 'choice',
                    options: [
                        'Блочным и поточным шифрованием',
                        'Симметричным и асимметричным шифрованием',
                        'Хешированием и подписью',
                        'Сжатием и кодированием'
                    ],
                    correct: 0
                }
            ]
        },

        // ---------- Тест к лекции 4: Алфавит ----------
        {
            key: 'test_3_1_4',
            groups: ['3-1'],
            type: 'test',
            title: 'Тест: 4. Алфавит',
            description: 'Выберите один правильный вариант в каждом вопросе.',
            xp: 15,
            file_name: null,
            questions: [
                {
                    text: 'Если используется алфавит из m символов, какими числами нумеруются символы?',
                    question_type: 'choice',
                    options: [
                        'От 1 до m',
                        'От 0 до m - 1',
                        'От -m до m',
                        'От 0 до m'
                    ],
                    correct: 1
                },
                {
                    text: 'Какое число ставится в соответствие букве А при нумерации русского алфавита из лекции?',
                    question_type: 'choice',
                    options: [
                        '0',
                        '1',
                        '32',
                        '33'
                    ],
                    correct: 0
                },
                {
                    text: 'Какое число ставится в соответствие букве Я в русском алфавите (33 буквы)?',
                    question_type: 'choice',
                    options: [
                        '0',
                        '31',
                        '32',
                        '33'
                    ],
                    correct: 2
                },
                {
                    text: 'Что означает запись a ≡ b (mod m)?',
                    question_type: 'choice',
                    options: [
                        'm | a - b',
                        'a | b - m',
                        'm = a - b',
                        'a = bm'
                    ],
                    correct: 0
                },
                {
                    text: 'Что означает запись a | b?',
                    question_type: 'choice',
                    options: [
                        'b = ak, k ∈ Z',
                        'a = bk, k ∈ Z',
                        'a + b = 0',
                        'a ≡ b (mod m)'
                    ],
                    correct: 0
                },
                {
                    text: 'Как обозначается н.о.д. чисел a и b?',
                    question_type: 'choice',
                    options: [
                        '[a, b]',
                        '(a, b)',
                        'gcd(a, b)',
                        'lcm(a, b)'
                    ],
                    correct: 1
                },
                {
                    text: 'Как называются числа a и b, если (a, b) = 1?',
                    question_type: 'choice',
                    options: [
                        'Чётные',
                        'Нечётные',
                        'Взаимно простые',
                        'Простые'
                    ],
                    correct: 2
                },
                {
                    text: 'Как обозначается н.о.к. чисел a и b?',
                    question_type: 'choice',
                    options: [
                        '(a, b)',
                        '[a, b]',
                        'a * b',
                        '|a - b|'
                    ],
                    correct: 1
                },
                {
                    text: 'Что из перечисленного НЕ входит в определение кольца?',
                    question_type: 'choice',
                    options: [
                        '⟨R, +⟩ — абелева группа',
                        'Операция * ассоциативна',
                        'Выполняются законы дистрибутивности',
                        'Операция * обязательно коммутативна'
                    ],
                    correct: 3
                },
                {
                    text: 'Что представляет собой множество Z_m = {0, 1, ..., m - 1} с операциями сложения и умножения по модулю m?',
                    question_type: 'choice',
                    options: [
                        'Кольцо классов вычетов целых чисел по модулю m',
                        'Множество всех простых чисел до m',
                        'Симметрическую группу подстановок',
                        'Множество целых чисел без ограничений'
                    ],
                    correct: 0
                }
            ]
        },

        // ---------- Тест к лекции 5: Шифр сдвига ----------
        {
            key: 'test_3_1_5',
            groups: ['3-1'],
            type: 'test',
            title: 'Тест: 5. Шифр сдвига',
            description: 'Выберите один правильный вариант в каждом вопросе.',
            xp: 15,
            file_name: null,
            questions: [
                {
                    text: 'Какую группу кольца Z_m использует шифр сдвига?',
                    question_type: 'choice',
                    options: [
                        'Мультипликативную группу',
                        'Аддитивную группу ⟨Z_m, +⟩',
                        'Группу подстановок',
                        'Группу точек эллиптической кривой'
                    ],
                    correct: 1
                },
                {
                    text: 'Как выглядит преобразование зашифрования в шифре сдвига?',
                    question_type: 'choice',
                    options: [
                        'E_K(X) = X + K',
                        'E_K(X) = X - K',
                        'E_K(X) = KX',
                        'E_K(X) = X^K'
                    ],
                    correct: 0
                },
                {
                    text: 'Как выглядит преобразование расшифрования в шифре сдвига?',
                    question_type: 'choice',
                    options: [
                        'D_K(Y) = Y + K',
                        'D_K(Y) = Y - K',
                        'D_K(Y) = KY',
                        'D_K(Y) = Y⁻¹K'
                    ],
                    correct: 1
                },
                {
                    text: 'Какой ключ использовал Гай Юлий Цезарь в своём шифре сдвига?',
                    question_type: 'choice',
                    options: [
                        'K = 1',
                        'K = 3',
                        'K = 7',
                        'K = 13'
                    ],
                    correct: 1
                },
                {
                    text: 'Сколько символов было в старом латинском алфавите, который использовал Цезарь?',
                    question_type: 'choice',
                    options: [
                        '26',
                        '23',
                        '33',
                        '24'
                    ],
                    correct: 1
                },
                {
                    text: 'Каких букв НЕ было в старом латинском алфавите Цезаря из 23 символов?',
                    question_type: 'choice',
                    options: [
                        'J, U, W',
                        'X, Y, Z',
                        'A, B, C',
                        'Q, W, E'
                    ],
                    correct: 0
                },
                {
                    text: 'Какой ключ используется в примере 2.1 из лекции (шифрование слова НЕДОВЕРЯЙВИКТОРУ)?',
                    question_type: 'choice',
                    options: [
                        'Г = 3',
                        'Г = 4',
                        'Г = 1',
                        'Г = 0'
                    ],
                    correct: 0
                }
            ]
        }
    ]
};