const sqlite3 = require('sqlite3').verbose();
const { HttpError } = require('./helpers');

const db = new sqlite3.Database(process.env.DB_FILE || './jobspace.db', (err) => {
    if (err) return console.error('ДҚ қосылу қатесі:', err.message);
    console.log('SQLite деректер қорына сәтті қосылды.');
});
db.serialize();

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'jobseeker' CHECK (role IN ('employer','jobseeker')),
    phone TEXT,
    city TEXT,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    industry TEXT,
    city TEXT,
    website TEXT,
    userId INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS vacancies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    salary INTEGER NOT NULL CHECK (salary >= 0),
    city TEXT,
    employmentType TEXT NOT NULL DEFAULT 'full-time' CHECK (employmentType IN ('full-time','part-time','remote','internship')),
    experienceRequired INTEGER NOT NULL DEFAULT 0 CHECK (experienceRequired >= 0),
    category TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    companyId INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS resumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    position TEXT NOT NULL,
    skills TEXT NOT NULL,
    experienceYears INTEGER NOT NULL DEFAULT 0 CHECK (experienceYears >= 0),
    education TEXT,
    about TEXT,
    expectedSalary INTEGER CHECK (expectedSalary >= 0),
    city TEXT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vacancyId INTEGER NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE,
    resumeId INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
    coverLetter TEXT,
    status TEXT NOT NULL DEFAULT 'Қаралуда' CHECK (status IN ('Қаралуда','Қабылданды','Бас тартылды')),
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (vacancyId, resumeId)
);
`;

// Демо деректер (кесте бос болғанда бір рет қана)
const SEED = `
INSERT INTO users (id, name, email, role, phone, city) VALUES
 (1, 'Айгерім Серікқызы', 'aigerim@astanatech.kz', 'employer', '+7 701 111 22 33', 'Астана'),
 (2, 'Данияр Нұрлан', 'daniyar@kaspidigital.kz', 'employer', '+7 702 222 33 44', 'Алматы'),
 (3, 'Эльмира Тұрарбек', 'elmira@example.kz', 'jobseeker', '+7 777 000 11 22', 'Алматы'),
 (4, 'Ерлан Бекболат', 'erlan@example.kz', 'jobseeker', '+7 705 333 44 55', 'Астана');
INSERT INTO companies (id, name, description, industry, city, website, userId) VALUES
 (1, 'Astana Tech', 'IT аутсорсинг және өнім әзірлеу компаниясы', 'IT', 'Астана', 'https://astanatech.example.kz', 1),
 (2, 'Kaspi Digital', 'Қаржылық технологиялар және мобильді қосымшалар', 'Fintech', 'Алматы', 'https://kaspidigital.example.kz', 2);
INSERT INTO vacancies (id, title, description, salary, city, employmentType, experienceRequired, category, status, companyId) VALUES
 (1, 'Node.js Developer', 'Express, REST API және SQL базаларымен жұмыс істейтін әзірлеуші қажет.', 600000, 'Астана', 'full-time', 2, 'IT', 'open', 1),
 (2, 'Frontend Developer (React)', 'Заманауи веб-интерфейстер жасайтын React әзірлеушісі.', 550000, 'Алматы', 'remote', 1, 'IT', 'open', 2),
 (3, 'QA Engineer', 'Веб-қосымшаларды қолмен және автоматты түрде тестілеу.', 400000, 'Астана', 'full-time', 1, 'IT', 'open', 1),
 (4, 'Маркетолог', 'Әлеуметтік желілер мен жарнама науқандарын жүргізу.', 350000, 'Алматы', 'part-time', 0, 'Маркетинг', 'open', 2),
 (5, 'Junior Python тағылымдамашысы', 'Тәжірибесі жоқ студенттерге арналған ақылы тағылымдама.', 150000, 'Астана', 'internship', 0, 'IT', 'open', 1);
INSERT INTO resumes (id, position, skills, experienceYears, education, about, expectedSalary, city, userId) VALUES
 (1, 'Junior Backend Developer', 'Node.js, Express, SQL, Git', 1, 'Информатика, бакалавр', 'Веб-қызметтерді әзірлеуге қызығамын.', 350000, 'Алматы', 3),
 (2, 'UI/UX дизайнер', 'Figma, Prototyping, Photoshop', 2, 'Дизайн, бакалавр', 'Қолданушыға ыңғайлы интерфейстер жасаймын.', 400000, 'Астана', 4);
INSERT INTO applications (id, vacancyId, resumeId, coverLetter, status) VALUES
 (1, 1, 1, 'Сәлеметсіз бе! Вакансияға қызығушылық танытып отырмын.', 'Қаралуда');
`;

db.exec(SCHEMA, (err) => {
    if (err) return console.error('Кесте құру қатесі:', err.message);
    db.get('SELECT COUNT(*) AS n FROM users', (e, row) => {
        if (!e && row.n === 0) db.exec(SEED, (e2) => e2 && console.error('Демо деректер қатесі:', e2.message));
    });
});

const run = (sql, p = []) => new Promise((ok, no) =>
    db.run(sql, p, function (err) { err ? no(err) : ok({ lastID: this.lastID, changes: this.changes }); }));
const all = (sql, p = []) => new Promise((ok, no) => db.all(sql, p, (e, r) => (e ? no(e) : ok(r))));
const get = (sql, p = []) => new Promise((ok, no) => db.get(sql, p, (e, r) => (e ? no(e) : ok(r))));

async function mustFind(table, id, label) {
    const row = await get(`SELECT * FROM ${table} WHERE id = ?`, [id]);
    if (!row) throw new HttpError(404, `${label} табылмады (id=${id})`);
    return row;
}

// ---------- Жалпы CRUD көмекшілері ----------
const COLS = {
    users: ['name', 'email', 'role', 'phone', 'city'],
    companies: ['name', 'description', 'industry', 'city', 'website', 'userId'],
    vacancies: ['title', 'description', 'salary', 'city', 'employmentType', 'experienceRequired', 'category', 'status', 'companyId'],
    resumes: ['position', 'skills', 'experienceYears', 'education', 'about', 'expectedSalary', 'city', 'userId'],
    applications: ['vacancyId', 'resumeId', 'coverLetter'],
};
const DEFAULTS = {
    users: { role: 'jobseeker' },
    vacancies: { employmentType: 'full-time', experienceRequired: 0, status: 'open' },
};
// Байланысты жазбалар бар ма — жазудан бұрын тексереміз
const CHECKS = {
    companies: (d) => mustFind('users', d.userId, 'Пайдаланушы'),
    vacancies: (d) => mustFind('companies', d.companyId, 'Компания'),
    resumes: (d) => mustFind('users', d.userId, 'Пайдаланушы'),
    applications: async (d) => {
        const v = await mustFind('vacancies', d.vacancyId, 'Вакансия');
        await mustFind('resumes', d.resumeId, 'Резюме');
        if (v.status !== 'open') throw new HttpError(409, 'Бұл вакансия жабық — өтініш қабылданбайды');
    },
};
const vals = (t, d) => COLS[t].map((k) => d[k] ?? (DEFAULTS[t] || {})[k] ?? null);

async function insertRow(t, d) {
    if (CHECKS[t]) await CHECKS[t](d);
    const r = await run(`INSERT INTO ${t} (${COLS[t].join(', ')}) VALUES (${COLS[t].map(() => '?').join(', ')})`, vals(t, d));
    return r.lastID;
}
async function updateRow(t, id, d) {
    if (CHECKS[t]) await CHECKS[t](d);
    await run(`UPDATE ${t} SET ${COLS[t].map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...vals(t, d), id]);
}
const deleteRow = (t, id) => run(`DELETE FROM ${t} WHERE id = ?`, [id]);

// ---------- JOIN сұраулары ----------
const VAC = `SELECT v.*, c.name AS companyName FROM vacancies v JOIN companies c ON c.id = v.companyId`;
const APP = `SELECT a.*, v.title AS vacancyTitle, c.name AS companyName, r.position, r.experienceYears,
    u.name AS applicantName, u.email AS applicantEmail
    FROM applications a
    JOIN vacancies v ON v.id = a.vacancyId
    JOIN companies c ON c.id = v.companyId
    JOIN resumes r ON r.id = a.resumeId
    JOIN users u ON u.id = r.userId`;

module.exports = { db, run, all, get, mustFind, insertRow, updateRow, deleteRow, VAC, APP };
