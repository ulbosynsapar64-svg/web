const express = require('express');
const { Vacancy, Company } = require('../models');
const { asyncHandler, HttpError } = require('../helpers');

const router = express.Router();
const FIELDS = ['title', 'description', 'salary', 'city', 'employmentType', 'experienceRequired', 'category', 'status', 'companyId'];

// =====================================================
// 1) SEQUELIZE (SQLite): вакансиялар CRUD
// =====================================================
router.get('/sequelize/vacancies', asyncHandler(async (req, res) => {
    const where = {};
    if (req.query.city) where.city = req.query.city;
    const rows = await Vacancy.findAll({
        where,
        include: [{ model: Company, attributes: ['id', 'name'] }],
        order: [['id', 'DESC']],
    });
    res.json(rows);
}));

router.get('/sequelize/vacancies/:id', asyncHandler(async (req, res) => {
    const v = await Vacancy.findByPk(req.params.id, { include: [{ model: Company, attributes: ['id', 'name'] }] });
    if (!v) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    res.json(v);
}));

router.post('/sequelize/vacancies', asyncHandler(async (req, res) => {
    const v = await Vacancy.create(req.body, { fields: FIELDS });
    res.status(201).json(v);
}));

router.put('/sequelize/vacancies/:id', asyncHandler(async (req, res) => {
    const v = await Vacancy.findByPk(req.params.id);
    if (!v) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    await v.update(req.body, { fields: FIELDS });
    res.json(v);
}));

router.delete('/sequelize/vacancies/:id', asyncHandler(async (req, res) => {
    const v = await Vacancy.findByPk(req.params.id);
    if (!v) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    await v.destroy();
    res.status(204).end();
}));

// =====================================================
// 2) MONGODB + MONGOOSE: вакансияға пікірлер
//    Іске қосу: MONGO_URL=mongodb://localhost:27017/jobspace node server.js
// =====================================================
let mongoose, Review;
async function getReview() {
    if (Review) return Review;
    if (!process.env.MONGO_URL) throw new HttpError(503, 'MongoDB қосылмаған (MONGO_URL орнатылмаған)');
    mongoose = require('mongoose');
    await mongoose.connect(process.env.MONGO_URL, { serverSelectionTimeoutMS: 3000 });
    const schema = new mongoose.Schema({
        vacancyId: { type: Number, required: [true, 'vacancyId міндетті'], min: [1, 'vacancyId ≥ 1'] },
        author: { type: String, required: [true, 'author міндетті'], trim: true, minlength: [2, 'author: кемінде 2 таңба'], maxlength: 100 },
        rating: { type: Number, required: [true, 'rating міндетті'], min: [1, 'rating: 1–5'], max: [5, 'rating: 1–5'] },
        text: { type: String, maxlength: [1000, 'text: ең көбі 1000 таңба'] },
        createdAt: { type: Date, default: Date.now },
    });
    Review = mongoose.models.Review || mongoose.model('Review', schema);
    return Review;
}

router.get('/mongo/reviews', asyncHandler(async (req, res) => {
    const R = await getReview();
    const filter = req.query.vacancyId ? { vacancyId: Number(req.query.vacancyId) } : {};
    res.json(await R.find(filter).sort({ createdAt: -1 }));
}));

router.post('/mongo/reviews', asyncHandler(async (req, res) => {
    const R = await getReview();
    const { vacancyId, author, rating, text } = req.body;
    const vac = await Vacancy.findByPk(vacancyId);
    if (!vac) throw new HttpError(404, `Вакансия табылмады (id=${vacancyId})`);
    res.status(201).json(await R.create({ vacancyId, author, rating, text }));
}));

router.put('/mongo/reviews/:id', asyncHandler(async (req, res) => {
    const R = await getReview();
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Пікір табылмады');
    const { author, rating, text } = req.body;
    const r = await R.findByIdAndUpdate(req.params.id, { author, rating, text }, { new: true, runValidators: true });
    if (!r) throw new HttpError(404, 'Пікір табылмады');
    res.json(r);
}));

router.delete('/mongo/reviews/:id', asyncHandler(async (req, res) => {
    const R = await getReview();
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Пікір табылмады');
    const r = await R.findByIdAndDelete(req.params.id);
    if (!r) throw new HttpError(404, 'Пікір табылмады');
    res.status(204).end();
}));

// =====================================================
// 3) MYSQL (mysql2): вакансияны қарау журналы
//    Іске қосу: MYSQL_URL=mysql://user:password@localhost:3306/jobspace node server.js
// =====================================================
let pool;
async function getPool() {
    if (pool) return pool;
    if (!process.env.MYSQL_URL) throw new HttpError(503, 'MySQL қосылмаған (MYSQL_URL орнатылмаған)');
    const mysql = require('mysql2/promise');
    const p = mysql.createPool(process.env.MYSQL_URL);
    await p.query(`CREATE TABLE IF NOT EXISTS vacancy_views (
        id INT AUTO_INCREMENT PRIMARY KEY,
        vacancyId INT NOT NULL,
        viewedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    pool = p;
    return pool;
}

router.post('/mysql/views', asyncHandler(async (req, res) => {
    const p = await getPool();
    const id = Number(req.body.vacancyId);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'vacancyId: оң бүтін сан болуы керек');
    if (!(await Vacancy.findByPk(id))) throw new HttpError(404, `Вакансия табылмады (id=${id})`);
    const [r] = await p.execute('INSERT INTO vacancy_views (vacancyId) VALUES (?)', [id]);
    res.status(201).json({ id: r.insertId, vacancyId: id });
}));

router.get('/mysql/views', asyncHandler(async (req, res) => {
    const p = await getPool();
    const [rows] = await p.query('SELECT vacancyId, COUNT(*) AS views FROM vacancy_views GROUP BY vacancyId ORDER BY views DESC');
    res.json(rows);
}));

// =====================================================
// Дерекқор қателерін HTTP кодтарына айналдыру
// =====================================================
router.use((err, req, res, next) => {
    switch (err.name) {
        case 'SequelizeUniqueConstraintError':
            return next(new HttpError(409, 'Дубликат: мән бұрыннан бар'));
        case 'SequelizeValidationError':
            return next(new HttpError(400, 'Валидация қатесі: енгізілген деректер дұрыс емес',
                err.errors.map((e) => ({ field: e.path, message: e.message }))));
        case 'SequelizeForeignKeyConstraintError':
            return next(new HttpError(400, 'Байланысты жазба (companyId) табылмады'));
        case 'ValidationError': // Mongoose
            return next(new HttpError(400, 'Валидация қатесі: енгізілген деректер дұрыс емес',
                Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }))));
        case 'CastError':
            return next(new HttpError(400, `${err.path}: формат қате`));
        case 'MongooseServerSelectionError':
            return next(new HttpError(503, 'MongoDB серверіне қосылу мүмкін емес'));
    }
    if (['ECONNREFUSED', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST'].includes(err.code)) {
        return next(new HttpError(503, 'Дерекқор серверіне қосылу мүмкін емес'));
    }
    next(err);
});

module.exports = router;