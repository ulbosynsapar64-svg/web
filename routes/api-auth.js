// Ескі (№9–10 зертханасы) /api/resource маршруттары: вакансияларға арналған қысқа CRUD.
// Тіркелу/кіру енді routes/auth-api.js ішінде (/auth/* және үйлесімділік үшін /api/*).
const express = require('express');
const { matchedData } = require('express-validator');
const { all, get, insertRow, updateRow, deleteRow, VAC } = require('../database');
const { authenticate, authorize } = require('../middleware/auth');
const H = require('../helpers');
const { HttpError, asyncHandler, validate } = H;

const router = express.Router();
const missing = (id) => new HttpError(404, `Вакансия табылмады (id=${id})`);

router.get('/resource', asyncHandler(async (req, res) => res.json(await all(`${VAC} ORDER BY v.id DESC`))));
router.get('/resource/:id', asyncHandler(async (req, res) => {
    const row = await get(`${VAC} WHERE v.id = ?`, [req.params.id]);
    if (!row) throw missing(req.params.id);
    res.json(row);
}));
router.post('/resource', authenticate, authorize('admin'), H.vacancyRules, validate, asyncHandler(async (req, res) => {
    const id = await insertRow('vacancies', matchedData(req, { locations: ['body'] }));
    res.status(201).json(await get(`${VAC} WHERE v.id = ?`, [id]));
}));
router.put('/resource/:id', authenticate, authorize('admin'), H.vacancyRules, validate, asyncHandler(async (req, res) => {
    if (!(await get('SELECT id FROM vacancies WHERE id = ?', [req.params.id]))) throw missing(req.params.id);
    await updateRow('vacancies', req.params.id, matchedData(req, { locations: ['body'] }));
    res.json(await get(`${VAC} WHERE v.id = ?`, [req.params.id]));
}));
router.delete('/resource/:id', authenticate, authorize('admin'), asyncHandler(async (req, res) => {
    if (!(await get('SELECT id FROM vacancies WHERE id = ?', [req.params.id]))) throw missing(req.params.id);
    await deleteRow('vacancies', req.params.id);
    res.status(204).end();
}));

module.exports = router;
