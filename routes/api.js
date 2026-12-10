const express = require('express');
const { query, matchedData } = require('express-validator');
const { run, all, get, insertRow, updateRow, deleteRow, VAC, APP } = require('../database');
const { authenticate, authorize, isAdmin } = require('../middleware/auth');
const H = require('../helpers');
const { HttpError, asyncHandler, send, validate } = H;

const router = express.Router();
const data = (req) => matchedData(req, { locations: ['body'] });
const NOT_OWNER = 'Қолжетімділік жоқ: бұл ресурс басқа пайдаланушыға тиесілі';

router.param('id', (req, res, next, value) => {
    if (!/^[1-9]\d*$/.test(value)) {
        return next(new HttpError(400, 'id оң бүтін сан болуы керек', [{ field: 'id', message: `"${value}" жарамсыз` }]));
    }
    req.params.id = Number(value);
    next();
});

router.get('/health', (req, res) => send(req, res, 200, { status: 'ok' }, { root: 'health', item: 'health' }));

// ---------- Иелік (ownership) көмекшілері ----------
const companyOwner = async (companyId) => (await get('SELECT userId FROM companies WHERE id = ?', [companyId]))?.userId ?? null;
const vacancyOwner = async (vacancyId) => (await get(
    'SELECT c.userId FROM vacancies v JOIN companies c ON c.id = v.companyId WHERE v.id = ?', [vacancyId]))?.userId ?? null;
const resumeOwner = async (resumeId) => (await get('SELECT userId FROM resumes WHERE id = ?', [resumeId]))?.userId ?? null;
const applicationParties = async (row) => [await resumeOwner(row.resumeId), await vacancyOwner(row.vacancyId)];

// Қарапайым user өз атынан жасайтын ресурстарда userId берілмесе, өз id-сі қойылады
const defaultOwner = (req, res, next) => {
    req.body = req.body || {};
    if (!isAdmin(req.user) && (req.body.userId === undefined || req.body.userId === '')) req.body.userId = req.user.id;
    next();
};

// ---------- Бір ресурс үшін GET (тізім, бір), POST, PUT, DELETE ----------
// c.public       — {list, read}: токенсіз ашық оқу
// c.readers/c.writers(row) — қатынасы бар user id-лері (admin әрқашан рұқсат)
// c.scope(user)  — admin емес пайдаланушыға тізімді шектеу
// c.checkBody(user, d) — жаңа/өзгертілген деректердің иесін тексеру
function crud(base, c) {
    const one = (id) => get(`${c.sql} WHERE ${c.a}.id = ?`, [id]);
    const must = async (id) => {
        const row = await one(id);
        if (!row) throw new HttpError(404, `${c.label} табылмады (id=${id})`);
        return row;
    };
    const guard = async (req, row, kind) => {
        if (isAdmin(req.user)) return;
        const ids = await (kind === 'read' ? (c.readers || c.writers) : c.writers)(row);
        if (!ids.includes(req.user.id)) throw new HttpError(403, NOT_OWNER);
    };
    const checkBody = async (req, d) => { if (c.checkBody && !isAdmin(req.user)) await c.checkBody(req.user, d); };
    const pre = c.prepare ? [c.prepare] : [];
    const listAuth = c.public?.list ? [] : [authenticate, ...(c.adminOnlyList ? [authorize('admin')] : [])];
    const readAuth = c.public?.read ? [] : [authenticate];

    if (!c.noList) {
        router.get(`/${base}`, ...listAuth, asyncHandler(async (req, res) => {
            const scope = c.scope && !isAdmin(req.user) ? c.scope(req.user) : null;
            const sql = `${c.sql}${scope ? ` WHERE ${scope.where}` : ''} ORDER BY ${c.a}.id`;
            send(req, res, 200, await all(sql, scope ? scope.params : []), c.names);
        }));
    }
    router.get(`/${base}/:id`, ...readAuth, asyncHandler(async (req, res) => {
        const row = await must(req.params.id);
        if (!c.public?.read) await guard(req, row, 'read');
        send(req, res, 200, row, c.names);
    }));
    router.post(`/${base}`, authenticate, ...(c.adminOnlyCreate ? [authorize('admin')] : []), ...pre, c.rules, validate,
        asyncHandler(async (req, res) => {
            const d = data(req);
            await checkBody(req, d);
            const id = await insertRow(c.table, d);
            res.set('Location', `/api/v1/${base}/${id}`);
            send(req, res, 201, await one(id), c.names);
        }));
    if (!c.noPut) {
        router.put(`/${base}/:id`, authenticate, ...pre, c.rules, validate, asyncHandler(async (req, res) => {
            const row = await must(req.params.id);
            await guard(req, row, 'write');
            const d = data(req);
            await checkBody(req, d);
            await updateRow(c.table, req.params.id, d);
            send(req, res, 200, await one(req.params.id), c.names);
        }));
    }
    router.delete(`/${base}/:id`, authenticate, asyncHandler(async (req, res) => {
        const row = await must(req.params.id);
        await guard(req, row, 'write');
        await deleteRow(c.table, req.params.id);
        send(req, res, 204);
    }));
}

// ---------- Вакансиялар: ашық оқу, сүзгі + беттеу ----------
router.get('/vacancies', [...H.vacancyFilterRules, ...H.pagination], validate, asyncHandler(async (req, res) => {
    const { clause, params } = H.vacancyFilter(req.query);
    const total = await get(`SELECT COUNT(*) AS n FROM vacancies v${clause}`, params);
    const rows = await all(`${VAC}${clause} ORDER BY v.id LIMIT ? OFFSET ?`, [...params, Number(req.query.limit) || 50, Number(req.query.offset) || 0]);
    res.set('X-Total-Count', String(total.n));
    send(req, res, 200, rows, { root: 'vacancies', item: 'vacancy' });
}));

// ---------- Өтініштер тізімі: admin — барлығы; user — өзі жіберген немесе өз компаниясына келгендер ----------
router.get('/applications', authenticate, [
    query('status').optional().isIn(H.STATUSES).withMessage(`status мәні: ${H.STATUSES.join(', ')}`),
    query('vacancyId').optional().isInt({ min: 1 }).withMessage('vacancyId: оң бүтін сан').toInt(),
    query('resumeId').optional().isInt({ min: 1 }).withMessage('resumeId: оң бүтін сан').toInt(),
], validate, asyncHandler(async (req, res) => {
    const { status, vacancyId, resumeId } = req.query;
    const where = [];
    const p = [];
    if (!isAdmin(req.user)) { where.push('(r.userId = ? OR c.userId = ?)'); p.push(req.user.id, req.user.id); }
    if (status) { where.push('a.status = ?'); p.push(status); }
    if (vacancyId) { where.push('a.vacancyId = ?'); p.push(Number(vacancyId)); }
    if (resumeId) { where.push('a.resumeId = ?'); p.push(Number(resumeId)); }
    const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    send(req, res, 200, await all(`${APP}${clause} ORDER BY a.id`, p), { root: 'applications', item: 'application' });
}));

// ---------- Ішкі (nested) ресурстар ----------
router.get('/companies/:id/vacancies', asyncHandler(async (req, res) => {
    if (!(await get('SELECT id FROM companies WHERE id = ?', [req.params.id]))) throw new HttpError(404, `Компания табылмады (id=${req.params.id})`);
    send(req, res, 200, await all(`${VAC} WHERE v.companyId = ? ORDER BY v.id`, [req.params.id]), { root: 'vacancies', item: 'vacancy' });
}));
router.get('/vacancies/:id/applications', authenticate, asyncHandler(async (req, res) => {
    const v = await get('SELECT id, companyId FROM vacancies WHERE id = ?', [req.params.id]);
    if (!v) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    if (!isAdmin(req.user) && (await companyOwner(v.companyId)) !== req.user.id) {
        throw new HttpError(403, 'Вакансияның өтініштерін тек компания иесі немесе admin көре алады');
    }
    send(req, res, 200, await all(`${APP} WHERE a.vacancyId = ? ORDER BY a.id`, [req.params.id]), { root: 'applications', item: 'application' });
}));

// ---------- Өтініш статусын өзгерту: компания иесі немесе admin ----------
router.patch('/applications/:id/status', authenticate, H.statusRules, validate, asyncHandler(async (req, res) => {
    const row = await get('SELECT id, vacancyId, resumeId FROM applications WHERE id = ?', [req.params.id]);
    if (!row) throw new HttpError(404, `Өтініш табылмады (id=${req.params.id})`);
    if (!isAdmin(req.user) && (await vacancyOwner(row.vacancyId)) !== req.user.id) {
        throw new HttpError(403, 'Статусты тек вакансияны жариялаған компания иесі немесе admin өзгерте алады');
    }
    await run('UPDATE applications SET status = ? WHERE id = ?', [data(req).status, req.params.id]);
    send(req, res, 200, await get(`${APP} WHERE a.id = ?`, [req.params.id]), { root: 'applications', item: 'application' });
}));

// ---------- CRUD ----------
const USER_COLS = 'u.id, u.name, u.email, u.role, u.phone, u.city, u.accessRole, u.createdAt'; // passwordHash ешқашан қайтарылмайды
crud('users', {
    table: 'users', sql: `SELECT ${USER_COLS} FROM users u`, a: 'u', label: 'Пайдаланушы', rules: H.userRules,
    names: { root: 'users', item: 'user' },
    adminOnlyList: true, adminOnlyCreate: true,
    readers: async (row) => [row.id], writers: async (row) => [row.id],
});
crud('companies', {
    table: 'companies', sql: 'SELECT c.* FROM companies c', a: 'c', label: 'Компания', rules: H.companyRules,
    names: { root: 'companies', item: 'company' }, public: { list: true, read: true },
    prepare: defaultOwner,
    writers: async (row) => [row.userId],
    checkBody: async (user, d) => { if (d.userId !== user.id) throw new HttpError(403, 'Компанияны тек өз атыңызға тіркей аласыз'); },
});
crud('vacancies', {
    table: 'vacancies', sql: VAC, a: 'v', label: 'Вакансия', rules: H.vacancyRules, noList: true,
    names: { root: 'vacancies', item: 'vacancy' }, public: { read: true },
    writers: async (row) => [await companyOwner(row.companyId)],
    checkBody: async (user, d) => {
        const owner = await companyOwner(d.companyId);
        if (owner !== null && owner !== user.id) throw new HttpError(403, 'Вакансияны тек өз компанияңыздың атынан жариялай аласыз');
    },
});
crud('resumes', {
    table: 'resumes', sql: 'SELECT r.* FROM resumes r', a: 'r', label: 'Резюме', rules: H.resumeRules,
    names: { root: 'resumes', item: 'resume' },
    prepare: defaultOwner,
    scope: (user) => ({ where: 'r.userId = ?', params: [user.id] }),
    writers: async (row) => [row.userId],
    checkBody: async (user, d) => { if (d.userId !== user.id) throw new HttpError(403, 'Резюмені тек өз атыңызға жасай аласыз'); },
});
crud('applications', {
    table: 'applications', sql: APP, a: 'a', label: 'Өтініш', rules: H.applicationRules, noList: true, noPut: true,
    names: { root: 'applications', item: 'application' },
    readers: applicationParties,                         // өтініш беруші + компания иесі
    writers: async (row) => [await resumeOwner(row.resumeId)], // өтінішті тек берген адам қайтарып ала алады
    checkBody: async (user, d) => {
        const owner = await resumeOwner(d.resumeId);
        if (owner !== null && owner !== user.id) throw new HttpError(403, 'Өтінішті тек өз резюмеңізбен жібере аласыз');
    },
});

module.exports = router;
