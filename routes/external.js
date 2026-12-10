const express = require('express');
const { query } = require('express-validator');
const { get } = require('../database');
const { authenticate } = require('../middleware/auth');
const { getRates } = require('../services/exchangeRates');
const H = require('../helpers');
const { HttpError, asyncHandler, validate } = H;

const router = express.Router();
const codes = (name) => query(name).optional({ values: 'falsy' })
    .matches(/^[A-Za-z]{3}(,[A-Za-z]{3})*$/).withMessage(`${name}: үтірмен бөлінген 3 әріптік валюта кодтары (мысалы USD,EUR)`);
const parseCodes = (v, fallback) => (v ? String(v).toUpperCase().split(',') : fallback);

// GET /api/v1/external/exchange-rates?base=KZT&symbols=USD,EUR
router.get('/external/exchange-rates', authenticate, [
    query('base').optional({ values: 'falsy' }).matches(/^[A-Za-z]{3}$/).withMessage('base: 3 әріптік валюта коды'),
    codes('symbols'),
], validate, asyncHandler(async (req, res) => {
    const base = (req.query.base || 'KZT').toUpperCase();
    const result = await getRates(base);
    const symbols = parseCodes(req.query.symbols, ['USD', 'EUR', 'RUB']);
    const rates = {};
    for (const s of symbols) {
        if (!(s in result.rates)) throw new HttpError(400, `Валюта қолдау таппады: ${s}`);
        rates[s] = result.rates[s];
    }
    res.json({ provider: result.provider, base: result.base, updatedAt: result.updatedAt, cached: result.cached, rates });
}));

// GET /api/v1/vacancies/:id/salary?currencies=USD,EUR — вакансия жалақысын (KZT) басқа валютаға аудару
router.get('/vacancies/:id/salary', authenticate, [codes('currencies')], validate, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'id оң бүтін сан болуы керек');
    const vacancy = await get('SELECT id, title, salary FROM vacancies WHERE id = ?', [id]);
    if (!vacancy) throw new HttpError(404, `Вакансия табылмады (id=${id})`);

    const result = await getRates('KZT');
    const converted = {};
    for (const cur of parseCodes(req.query.currencies, ['USD', 'EUR', 'RUB'])) {
        if (!(cur in result.rates)) throw new HttpError(400, `Валюта қолдау таппады: ${cur}`);
        converted[cur] = Math.round(vacancy.salary * result.rates[cur] * 100) / 100;
    }
    res.json({
        vacancyId: vacancy.id, title: vacancy.title, salary: vacancy.salary, currency: 'KZT',
        converted, rateSource: { provider: result.provider, updatedAt: result.updatedAt, cached: result.cached },
    });
}));

module.exports = router;
