const { Sequelize, DataTypes } = require('sequelize');

// Бұрынғы jobspace.db файлына қосыламыз (database.js қолданатын файл)
const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: process.env.DB_FILE || './jobspace.db',
    logging: false,
});

const TYPES = ['full-time', 'part-time', 'remote', 'internship'];

const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.TEXT, allowNull: false, validate: { len: { args: [2, 100], msg: 'name: 2–100 таңба болуы керек' } } },
    email: { type: DataTypes.TEXT, allowNull: false, unique: true, validate: { isEmail: { msg: 'email форматы қате' } } },
    role: { type: DataTypes.TEXT, allowNull: false, defaultValue: 'jobseeker', validate: { isIn: { args: [['employer', 'jobseeker']], msg: 'role мәні: employer, jobseeker' } } },
    phone: { type: DataTypes.TEXT, validate: { is: { args: /^\+?[0-9\s()-]{7,20}$/, msg: 'phone форматы қате' } } },
    city: DataTypes.TEXT,
}, { tableName: 'users', timestamps: false });

const Company = sequelize.define('Company', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.TEXT, allowNull: false, validate: { len: { args: [2, 100], msg: 'name: 2–100 таңба болуы керек' } } },
    description: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: { msg: 'description бос болмауы керек' } } },
    industry: DataTypes.TEXT,
    city: DataTypes.TEXT,
    website: { type: DataTypes.TEXT, validate: { isUrl: { msg: 'website: дұрыс URL болуы керек' } } },
    userId: { type: DataTypes.INTEGER, allowNull: false },
}, { tableName: 'companies', timestamps: false });

const Vacancy = sequelize.define('Vacancy', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: {
        type: DataTypes.TEXT, allowNull: false,
        validate: { notEmpty: { msg: 'title бос болмауы керек' }, len: { args: [2, 100], msg: 'title: 2–100 таңба болуы керек' } },
    },
    description: { type: DataTypes.TEXT, validate: { len: { args: [0, 2000], msg: 'description: ең көбі 2000 таңба' } } },
    salary: {
        type: DataTypes.INTEGER, allowNull: false,
        validate: {
            isInt: { msg: 'salary: бүтін сан болуы керек' },
            min: { args: [0], msg: 'salary: 0-ден кем болмауы керек' },
            max: { args: [10000000], msg: 'salary: 10 000 000-нан аспауы керек' },
        },
    },
    city: DataTypes.TEXT,
    employmentType: {
        type: DataTypes.TEXT, allowNull: false, defaultValue: 'full-time',
        validate: { isIn: { args: [TYPES], msg: `employmentType мәні: ${TYPES.join(', ')}` } },
    },
    experienceRequired: {
        type: DataTypes.INTEGER, allowNull: false, defaultValue: 0,
        validate: { min: { args: [0], msg: 'experienceRequired: ≥ 0' }, max: { args: [40], msg: 'experienceRequired: ≤ 40' } },
    },
    category: DataTypes.TEXT,
    status: {
        type: DataTypes.TEXT, allowNull: false, defaultValue: 'open',
        validate: { isIn: { args: [['open', 'closed']], msg: 'status мәні: open, closed' } },
    },
    companyId: { type: DataTypes.INTEGER, allowNull: false },
}, {
    tableName: 'vacancies',
    timestamps: false,
    // Модель деңгейіндегі (custom) валидатор
    validate: {
        internshipSalary() {
            if (this.employmentType === 'internship' && this.salary > 300000) {
                throw new Error('Тағылымдама жалақысы 300 000-нан аспауы керек');
            }
        },
    },
});

Vacancy.belongsTo(Company, { foreignKey: 'companyId' });
Company.hasMany(Vacancy, { foreignKey: 'companyId' });

module.exports = { sequelize, User, Company, Vacancy };