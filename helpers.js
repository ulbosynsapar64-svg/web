const http = require('http');
const { body, query, validationResult } = require('express-validator');

class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- JSON / XML ----------
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function toXml(tag, v) {
    if (v === null || v === undefined) return `<${tag}/>`;
    if (Array.isArray(v)) return `<${tag}>${v.map((x) => toXml('item', x)).join('')}</${tag}>`;
    if (typeof v === 'object') return `<${tag}>${Object.entries(v).map(([k, x]) => toXml(k, x)).join('')}</${tag}>`;
    return `<${tag}>${esc(v)}</${tag}>`;
}
function send(req, res, status, data, names = { root: 'response', item: 'item' }) {
    if (status === 204) return res.status(204).end();
    if (req.query.format === 'xml' || req.accepts(['json', 'xml']) === 'xml') {
        const xml = Array.isArray(data)
            ? `<${names.root}>${data.map((d) => toXml(names.item, d)).join('')}</${names.root}>`
            : toXml(names.item, data);
        return res.status(status).type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n${xml}`);
    }
    res.status(status).json(data);
}

// ---------- Валидация ----------
const STATUSES = ['Қаралуда', 'Қабылданды', 'Бас тартылды'];
const TYPES = ['full-time', 'part-time', 'remote', 'internship'];
const ROLES = ['employer', 'jobseeker'];
const opt = { values: 'falsy' };

const str = (n, min, max) => body(n).trim().isLength({ min, max }).withMessage(`${n}: ${min}–${max} таңба болуы керек`);
const optStr = (n, max) => body(n).optional(opt).trim().isLength({ max }).withMessage(`${n}: ең көбі ${max} таңба`);
const email = (n = 'email') => body(n).trim().isEmail().withMessage(`${n}: email форматы қате`).toLowerCase();
const idF = (n) => body(n).isInt({ min: 1 }).withMessage(`${n}: оң бүтін сан (id) болуы керек`).toInt();
const intF = (n, min, max) => body(n).isInt({ min, max }).withMessage(`${n}: ${min}–${max} аралығындағы бүтін сан болуы керек`).toInt();
const optInt = (n, min, max) => body(n).optional(opt).isInt({ min, max }).withMessage(`${n}: ${min}–${max} аралығындағы бүтін сан болуы керек`).toInt();
const oneOf = (n, list) => body(n).optional(opt).isIn(list).withMessage(`${n} мәні: ${list.join(', ')}`);

const userRules = [str('name', 2, 100), email(), oneOf('role', ROLES), optStr('phone', 20), optStr('city', 60)];
const companyBase = [
    str('name', 2, 100), str('description', 1, 1000), optStr('industry', 60), optStr('city', 60),
    body('website').optional(opt).trim().isURL().withMessage('website: дұрыс URL болуы керек'),
];
const companyRules = [...companyBase, idF('userId')];
const vacancyRules = [
    str('title', 2, 100), optStr('description', 2000), intF('salary', 0, 10000000), optStr('city', 60),
    oneOf('employmentType', TYPES), optInt('experienceRequired', 0, 40), optStr('category', 60),
    oneOf('status', ['open', 'closed']), idF('companyId'),
];
const resumeBase = [
    str('position', 2, 100), str('skills', 2, 500), intF('experienceYears', 0, 60), optStr('education', 200),
    optStr('about', 1000), optInt('expectedSalary', 0, 10000000), optStr('city', 60),
];
const resumeRules = [...resumeBase, idF('userId')];
const applicationRules = [idF('vacancyId'), idF('resumeId'), optStr('coverLetter', 1000)];
const statusRules = [body('status').isIn(STATUSES).withMessage(`status мәні: ${STATUSES.join(', ')}`)];

const vacancyFilterRules = [
    query('q').optional(opt).trim().isLength({ max: 100 }).withMessage('q: ең көбі 100 таңба'),
    query('city').optional(opt).trim().isLength({ max: 60 }).withMessage('city: ең көбі 60 таңба'),
    query('type').optional(opt).isIn(TYPES).withMessage(`type мәні: ${TYPES.join(', ')}`),
    query('minSalary').optional(opt).isInt({ min: 0 }).withMessage('minSalary: ≥ 0 бүтін сан').toInt(),
    query('companyId').optional(opt).isInt({ min: 1 }).withMessage('companyId: оң бүтін сан').toInt(),
];
const pagination = [
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit: 1–100').toInt(),
    query('offset').optional().isInt({ min: 0 }).withMessage('offset: ≥ 0').toInt(),
];

function vacancyFilter(q) {
    const where = [];
    const params = [];
    if (q.q) { where.push('(v.title LIKE ? OR v.description LIKE ?)'); params.push(`%${q.q}%`, `%${q.q}%`); }
    if (q.city) { where.push('v.city LIKE ?'); params.push(`%${q.city}%`); }
    if (q.type) { where.push('v.employmentType = ?'); params.push(q.type); }
    if (q.minSalary) { where.push('v.salary >= ?'); params.push(Number(q.minSalary)); }
    if (q.companyId) { where.push('v.companyId = ?'); params.push(Number(q.companyId)); }
    return { clause: where.length ? ` WHERE ${where.join(' AND ')}` : '', params };
}

const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) return next();
    const details = errors.array().map((e) => ({ field: e.path, message: e.msg }));
    next(new HttpError(400, 'Валидация қатесі: енгізілген деректер дұрыс емес', details));
};

// ---------- Қателерді өңдеу ----------
const notFound = (req, res, next) => next(new HttpError(404, `Маршрут табылмады: ${req.method} ${req.originalUrl}`));

const DUPLICATES = {
    'companies.userId': 'Бұл пайдаланушы компанияны бұрын тіркеген (1 пайдаланушы — 1 компания)',
    'users.email': 'Бұл email бұрыннан тіркелген',
    'applications.vacancyId': 'Осы резюмемен бұл вакансияға өтініш бұрын жіберілген',
};

function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    let status = err.status || 500;
    let message = err.message;
    let details = err.details;

    if (err.type === 'entity.parse.failed') {
        status = 400;
        message = 'JSON форматы қате';
    } else if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        if (/UNIQUE/.test(err.message)) {
            const m = /UNIQUE constraint failed: (.+)$/.exec(err.message);
            const known = Object.keys(DUPLICATES).find((k) => m && m[1].includes(k));
            status = 409;
            message = known ? DUPLICATES[known] : `Дубликат: ${m ? m[1] : 'мән'} бұрыннан бар`;
        } else {
            status = 400;
            message = 'Байланысты жазба табылмады немесе мән шектеуден тыс';
        }
    }
    // Күтпеген қателердің ішкі мәліметін жасырамыз; әдейі қойылған HttpError (502/503/504 және т.б.) хабарламасы сақталады
    if (status >= 500 && !(err instanceof HttpError)) {
        console.error(err);
        message = 'Ішкі сервер қатесі';
        details = undefined;
    }

    const payload = { status, error: http.STATUS_CODES[status] || 'Error', message };
    if (details) payload.details = details;

    if (/^\/(api|auth)(\/|\?|$|-)/.test(req.originalUrl)) return send(req, res, status, payload, { root: 'error', item: 'error' });
    res.status(status).render('error', { status, message, details: details || [] });
}

module.exports = {
    HttpError, asyncHandler, send, validate, notFound, errorHandler, vacancyFilter,
    STATUSES, TYPES, str, optStr, email,
    userRules, companyBase, companyRules, vacancyRules, resumeBase, resumeRules, applicationRules, statusRules,
    vacancyFilterRules, pagination,
};
