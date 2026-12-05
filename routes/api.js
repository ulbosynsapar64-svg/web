const express = require('express');
const { query } = require('express-validator');
const { run, all, get, insertRow, updateRow, deleteRow, VAC, APP } = require('../database');
const H = require('../helpers');
const { HttpError, asyncHandler, send, validate } = H;
const { matchedData } = require('express-validator');

const router = express.Router();
const data = (req) => matchedData(req, { locations: ['body'] });

router.param('id', (req, res, next, value) => {
    if (!/^[1-9]\d*$/.test(value)) {
        return next(new HttpError(400, 'id оң бүтін сан болуы керек', [{ field: 'id', message: `"${value}" жарамсыз` }]));
    }
    req.params.id = Number(value);
    next();
});

router.get('/health', (req, res) => send(req, res, 200, { status: 'ok' }, { root: 'health', item: 'health' }));

// Бір ресурс үшін GET (тізім, бір), POST, PUT, DELETE
function crud(base, c) {
    const one = (id) => get(`${c.sql} WHERE ${c.a}.id = ?`, [id]);
    const must = async (id) => {
        const row = await one(id);
        if (!row) throw new HttpError(404, `${c.label} табылмады (id=${id})`);
        return row;
    };
    if (!c.noList) {
        router.get(`/${base}`, asyncHandler(async (req, res) =>
            send(req, res, 200, await all(`${c.sql} ORDER BY ${c.a}.id`), c.names)));
    }
    router.get(`/${base}/:id`, asyncHandler(async (req, res) => send(req, res, 200, await must(req.params.id), c.names)));
    router.post(`/${base}`, c.rules, validate, asyncHandler(async (req, res) => {
        const id = await insertRow(c.table, data(req));
        res.set('Location', `/api/v1/${base}/${id}`);
        send(req, res, 201, await one(id), c.names);
    }));
    if (!c.noPut) {
        router.put(`/${base}/:id`, c.rules, validate, asyncHandler(async (req, res) => {
            await must(req.params.id);
            await updateRow(c.table, req.params.id, data(req));
            send(req, res, 200, await one(req.params.id), c.names);
        }));
    }
    router.delete(`/${base}/:id`, asyncHandler(async (req, res) => {
        await must(req.params.id);
        await deleteRow(c.table, req.params.id);
        send(req, res, 204);
    }));
}

// ---------- Сүзгісі бар тізімдер ----------
router.get('/vacancies', [...H.vacancyFilterRules, ...H.pagination], validate, asyncHandler(async (req, res) => {
    const { clause, params } = H.vacancyFilter(req.query);
    const total = await get(`SELECT COUNT(*) AS n FROM vacancies v${clause}`, params);
    const rows = await all(`${VAC}${clause} ORDER BY v.id LIMIT ? OFFSET ?`, [...params, Number(req.query.limit) || 50, Number(req.query.offset) || 0]);
    res.set('X-Total-Count', String(total.n));
    send(req, res, 200, rows, { root: 'vacancies', item: 'vacancy' });
}));

router.get('/applications', [
    query('status').optional().isIn(H.STATUSES).withMessage(`status мәні: ${H.STATUSES.join(', ')}`),
    query('vacancyId').optional().isInt({ min: 1 }).withMessage('vacancyId: оң бүтін сан').toInt(),
    query('resumeId').optional().isInt({ min: 1 }).withMessage('resumeId: оң бүтін сан').toInt(),
], validate, asyncHandler(async (req, res) => {
    const { status, vacancyId, resumeId } = req.query;
    const where = [];
    const p = [];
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
router.get('/vacancies/:id/applications', asyncHandler(async (req, res) => {
    if (!(await get('SELECT id FROM vacancies WHERE id = ?', [req.params.id]))) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    send(req, res, 200, await all(`${APP} WHERE a.vacancyId = ? ORDER BY a.id`, [req.params.id]), { root: 'applications', item: 'application' });
}));

// ---------- Өтініш статусын өзгерту ----------
router.patch('/applications/:id/status', H.statusRules, validate, asyncHandler(async (req, res) => {
    if (!(await get('SELECT id FROM applications WHERE id = ?', [req.params.id]))) throw new HttpError(404, `Өтініш табылмады (id=${req.params.id})`);
    await run('UPDATE applications SET status = ? WHERE id = ?', [data(req).status, req.params.id]);
    send(req, res, 200, await get(`${APP} WHERE a.id = ?`, [req.params.id]), { root: 'applications', item: 'application' });
}));

// ---------- CRUD ----------
crud('users', { table: 'users', sql: 'SELECT u.* FROM users u', a: 'u', label: 'Пайдаланушы', rules: H.userRules, names: { root: 'users', item: 'user' } });
crud('companies', { table: 'companies', sql: 'SELECT c.* FROM companies c', a: 'c', label: 'Компания', rules: H.companyRules, names: { root: 'companies', item: 'company' } });
crud('vacancies', { table: 'vacancies', sql: VAC, a: 'v', label: 'Вакансия', rules: H.vacancyRules, noList: true, names: { root: 'vacancies', item: 'vacancy' } });
crud('resumes', { table: 'resumes', sql: 'SELECT r.* FROM resumes r', a: 'r', label: 'Резюме', rules: H.resumeRules, names: { root: 'resumes', item: 'resume' } });
crud('applications', { table: 'applications', sql: APP, a: 'a', label: 'Өтініш', rules: H.applicationRules, noList: true, noPut: true, names: { root: 'applications', item: 'application' } });

module.exports = router;
