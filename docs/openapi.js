// OpenAPI 3.0 құжаттамасы. Swagger UI: /api-docs, JSON: /api-docs.json

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const resp = (name) => ({ $ref: `#/components/responses/${name}` });
const json = (schema, example) => ({ 'application/json': { schema, ...(example !== undefined ? { example } : {}) } });
const ok = (description, schema, example) => ({ description, content: json(schema, example) });
const arr = (name) => ({ type: 'array', items: ref(name) });
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 }, example: 1 };
const secured = [{ bearerAuth: [] }];

const exampleVacancy = {
    id: 1, title: 'Node.js Developer', description: 'Express, REST API және SQL', salary: 600000, city: 'Астана',
    employmentType: 'full-time', experienceRequired: 2, category: 'IT', status: 'open', companyId: 1,
    createdAt: '2026-12-01 10:00:00', companyName: 'Astana Tech',
};
const exampleCompany = { id: 1, name: 'Astana Tech', description: 'IT аутсорсинг компаниясы', industry: 'IT', city: 'Астана', website: 'https://astanatech.example.kz', userId: 1, createdAt: '2026-12-01 10:00:00' };
const exampleResume = { id: 1, position: 'Junior Backend Developer', skills: 'Node.js, Express, SQL', experienceYears: 1, education: 'Информатика', about: 'Веб-қызметтерге қызығамын', expectedSalary: 350000, city: 'Алматы', userId: 3, createdAt: '2026-12-01 10:00:00' };
const exampleApplication = { id: 1, vacancyId: 1, resumeId: 1, coverLetter: 'Сәлеметсіз бе!', status: 'Қаралуда', createdAt: '2026-12-01 10:00:00', vacancyTitle: 'Node.js Developer', companyName: 'Astana Tech', position: 'Junior Backend Developer', experienceYears: 1, applicantName: 'Эльмира Тұрарбек', applicantEmail: 'elmira@example.kz' };
const exampleUser = { id: 3, name: 'Эльмира Тұрарбек', email: 'elmira@example.kz', role: 'jobseeker', phone: '+7 777 000 11 22', city: 'Алматы', accessRole: 'user', createdAt: '2026-12-01 10:00:00' };

const schemas = {
    Error: {
        type: 'object', properties: {
            status: { type: 'integer', example: 400 }, error: { type: 'string', example: 'Bad Request' },
            message: { type: 'string', example: 'Валидация қатесі: енгізілген деректер дұрыс емес' },
            details: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
        },
    },
    RegisterRequest: {
        type: 'object', required: ['name', 'email', 'password'], properties: {
            name: { type: 'string', minLength: 2, maxLength: 100, example: 'Aruzhan' },
            email: { type: 'string', format: 'email', example: 'aruzhan@example.kz' },
            password: { type: 'string', minLength: 8, maxLength: 72, format: 'password', example: 'StrongPass123' },
            role: { type: 'string', enum: ['user', 'admin'], default: 'user', description: 'Әдепкі — user. admin үшін дұрыс adminKey қажет.' },
            adminKey: { type: 'string', description: 'ADMIN_REGISTRATION_KEY мәні (тек role=admin үшін)', example: 'secret-admin-key' },
        },
    },
    LoginRequest: {
        type: 'object', required: ['email', 'password'], properties: {
            email: { type: 'string', format: 'email', example: 'aruzhan@example.kz' },
            password: { type: 'string', format: 'password', example: 'StrongPass123' },
        },
    },
    AuthUser: { type: 'object', properties: { id: { type: 'integer', example: 5 }, name: { type: 'string', example: 'Aruzhan' }, email: { type: 'string', example: 'aruzhan@example.kz' }, role: { type: 'string', enum: ['admin', 'user'], example: 'user' } } },
    LoginResponse: {
        type: 'object', properties: {
            token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
            tokenType: { type: 'string', example: 'Bearer' }, expiresIn: { type: 'string', example: '1h' }, user: ref('AuthUser'),
        },
    },
    RoleRequest: { type: 'object', required: ['role'], properties: { role: { type: 'string', enum: ['admin', 'user'], example: 'admin' } } },
    User: {
        type: 'object', properties: {
            id: { type: 'integer' }, name: { type: 'string' }, email: { type: 'string' }, role: { type: 'string', enum: ['employer', 'jobseeker'] },
            phone: { type: 'string', nullable: true }, city: { type: 'string', nullable: true }, accessRole: { type: 'string', enum: ['admin', 'user'] }, createdAt: { type: 'string' },
        },
    },
    UserInput: { type: 'object', required: ['name', 'email'], properties: { name: { type: 'string', example: 'Ержан' }, email: { type: 'string', format: 'email', example: 'erzhan@example.kz' }, role: { type: 'string', enum: ['employer', 'jobseeker'] }, phone: { type: 'string' }, city: { type: 'string' } } },
    Company: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, description: { type: 'string' }, industry: { type: 'string' }, city: { type: 'string' }, website: { type: 'string' }, userId: { type: 'integer' }, createdAt: { type: 'string' } } },
    CompanyInput: {
        type: 'object', required: ['name', 'description'], properties: {
            name: { type: 'string', example: 'Astana Tech' }, description: { type: 'string', example: 'IT аутсорсинг компаниясы' },
            industry: { type: 'string', example: 'IT' }, city: { type: 'string', example: 'Астана' }, website: { type: 'string', example: 'https://astanatech.example.kz' },
            userId: { type: 'integer', description: 'Иесі. user үшін міндетті емес (өз id-сі қойылады), басқа id берсе — 403.' },
        },
    },
    Vacancy: { type: 'object', properties: { id: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, salary: { type: 'integer' }, city: { type: 'string' }, employmentType: { type: 'string', enum: ['full-time', 'part-time', 'remote', 'internship'] }, experienceRequired: { type: 'integer' }, category: { type: 'string' }, status: { type: 'string', enum: ['open', 'closed'] }, companyId: { type: 'integer' }, companyName: { type: 'string' }, createdAt: { type: 'string' } } },
    VacancyInput: {
        type: 'object', required: ['title', 'salary', 'companyId'], properties: {
            title: { type: 'string', example: 'Node.js Developer' }, description: { type: 'string', example: 'Express, REST API және SQL' },
            salary: { type: 'integer', minimum: 0, example: 600000, description: 'Жалақы, теңге (KZT)' }, city: { type: 'string', example: 'Астана' },
            employmentType: { type: 'string', enum: ['full-time', 'part-time', 'remote', 'internship'], default: 'full-time' },
            experienceRequired: { type: 'integer', minimum: 0, example: 2 }, category: { type: 'string', example: 'IT' },
            status: { type: 'string', enum: ['open', 'closed'], default: 'open' }, companyId: { type: 'integer', example: 1 },
        },
    },
    Resume: { type: 'object', properties: { id: { type: 'integer' }, position: { type: 'string' }, skills: { type: 'string' }, experienceYears: { type: 'integer' }, education: { type: 'string' }, about: { type: 'string' }, expectedSalary: { type: 'integer' }, city: { type: 'string' }, userId: { type: 'integer' }, createdAt: { type: 'string' } } },
    ResumeInput: {
        type: 'object', required: ['position', 'skills', 'experienceYears'], properties: {
            position: { type: 'string', example: 'Junior Backend Developer' }, skills: { type: 'string', example: 'Node.js, Express, SQL' },
            experienceYears: { type: 'integer', example: 1 }, education: { type: 'string', example: 'Информатика, бакалавр' }, about: { type: 'string' },
            expectedSalary: { type: 'integer', example: 350000 }, city: { type: 'string', example: 'Алматы' },
            userId: { type: 'integer', description: 'user үшін міндетті емес (өз id-сі қойылады)' },
        },
    },
    Application: { type: 'object', properties: { id: { type: 'integer' }, vacancyId: { type: 'integer' }, resumeId: { type: 'integer' }, coverLetter: { type: 'string' }, status: { type: 'string', enum: ['Қаралуда', 'Қабылданды', 'Бас тартылды'] }, createdAt: { type: 'string' }, vacancyTitle: { type: 'string' }, companyName: { type: 'string' }, position: { type: 'string' }, applicantName: { type: 'string' }, applicantEmail: { type: 'string' } } },
    ApplicationInput: { type: 'object', required: ['vacancyId', 'resumeId'], properties: { vacancyId: { type: 'integer', example: 1 }, resumeId: { type: 'integer', example: 1 }, coverLetter: { type: 'string', example: 'Сәлеметсіз бе! Вакансияға қызығамын.' } } },
    StatusInput: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['Қаралуда', 'Қабылданды', 'Бас тартылды'], example: 'Қабылданды' } } },
    ExchangeRates: {
        type: 'object', properties: {
            provider: { type: 'string', example: 'open.er-api.com' }, base: { type: 'string', example: 'KZT' },
            updatedAt: { type: 'string', example: 'Thu, 10 Dec 2026 00:02:31 +0000' }, cached: { type: 'boolean', example: false },
            rates: { type: 'object', additionalProperties: { type: 'number' }, example: { USD: 0.00195, EUR: 0.00167, RUB: 0.158 } },
        },
    },
    SalaryConversion: {
        type: 'object', properties: {
            vacancyId: { type: 'integer', example: 1 }, title: { type: 'string', example: 'Node.js Developer' },
            salary: { type: 'integer', example: 600000 }, currency: { type: 'string', example: 'KZT' },
            converted: { type: 'object', additionalProperties: { type: 'number' }, example: { USD: 1170, EUR: 1002, RUB: 94800 } },
            rateSource: { type: 'object', properties: { provider: { type: 'string' }, updatedAt: { type: 'string' }, cached: { type: 'boolean' } } },
        },
    },
};

const errorExample = (status, error, message) => ({ status, error, message });
const responses = {
    BadRequest: { description: '400 — валидация қатесі', content: json(ref('Error'), { ...errorExample(400, 'Bad Request', 'Валидация қатесі: енгізілген деректер дұрыс емес'), details: [{ field: 'salary', message: 'salary: 0–10000000 аралығындағы бүтін сан болуы керек' }] }) },
    Unauthorized: { description: '401 — токен жоқ, жарамсыз немесе мерзімі өткен', content: json(ref('Error'), errorExample(401, 'Unauthorized', 'Authorization: Bearer <token> тақырыбы қажет')) },
    Forbidden: { description: '403 — рөл/иелік бойынша рұқсат жоқ', content: json(ref('Error'), errorExample(403, 'Forbidden', 'Қолжетімділік жоқ: қажетті рөл — admin')) },
    NotFound: { description: '404 — ресурс табылмады', content: json(ref('Error'), errorExample(404, 'Not Found', 'Вакансия табылмады (id=999)')) },
    Conflict: { description: '409 — дубликат немесе қайшылық', content: json(ref('Error'), errorExample(409, 'Conflict', 'Бұл email бұрыннан тіркелген')) },
    TooMany: { description: '429 — сұраныс тым жиі', content: json(ref('Error'), errorExample(429, 'Too Many Requests', 'Тым көп қате әрекет. 1 минуттан кейін қайталаңыз')) },
    ExternalDown: { description: '502/503/504 — сыртқы қызмет қолжетімсіз, уақыты өтті немесе жарамсыз жауап қайтарды', content: json(ref('Error'), errorExample(503, 'Service Unavailable', 'Сыртқы валюта қызметі қолжетімсіз')) },
    ServerError: { description: '500 — ішкі сервер қатесі', content: json(ref('Error'), errorExample(500, 'Internal Server Error', 'Ішкі сервер қатесі')) },
};
const R = (...names) => Object.fromEntries(names.map(([code, n]) => [code, resp(n)]));

// ---------- CRUD жолдарын жасау ----------
function crudPaths(base, o) {
    const tag = o.tag;
    const body = (name, example) => ({ required: true, content: json(ref(name), example) });
    const paths = {};
    const list = {
        tags: [tag], summary: o.listSummary, description: o.listDescription, ...(o.listPublic ? {} : { security: secured }),
        responses: { 200: ok('Сәтті', arr(o.schema), [o.example]), ...(o.listPublic ? {} : R([401, 'Unauthorized'], [403, 'Forbidden'])) },
    };
    if (!o.noList) paths[`/api/v1/${base}`] = { get: list };
    const collection = paths[`/api/v1/${base}`] || (paths[`/api/v1/${base}`] = {});
    collection.post = {
        tags: [tag], summary: o.createSummary, description: o.createDescription, security: secured,
        requestBody: body(o.input, o.inputExample),
        responses: { 201: { description: 'Жасалды', headers: { Location: { schema: { type: 'string' } } }, content: json(ref(o.schema), o.example) }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound'], [409, 'Conflict']) },
    };
    const item = (paths[`/api/v1/${base}/{id}`] = {});
    item.get = {
        tags: [tag], summary: o.getSummary, description: o.getDescription, parameters: [idParam], ...(o.readPublic ? {} : { security: secured }),
        responses: { 200: ok('Сәтті', ref(o.schema), o.example), ...R([400, 'BadRequest'], ...(o.readPublic ? [] : [[401, 'Unauthorized'], [403, 'Forbidden']]), [404, 'NotFound']) },
    };
    if (!o.noPut) {
        item.put = {
            tags: [tag], summary: o.updateSummary, description: o.updateDescription, parameters: [idParam], security: secured,
            requestBody: body(o.input, o.inputExample),
            responses: { 200: ok('Жаңартылды', ref(o.schema), o.example), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound'], [409, 'Conflict']) },
        };
    }
    item.delete = {
        tags: [tag], summary: o.deleteSummary, description: o.deleteDescription, parameters: [idParam], security: secured,
        responses: { 204: { description: 'Өшірілді (дене жоқ)' }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
    };
    return paths;
}

const rolesNote = '\n\n**Қолжетімділік:** ';

const paths = {
    '/auth/register': {
        post: {
            tags: ['Auth'], summary: 'Пайдаланушыны тіркеу',
            description: 'Жаңа аккаунт жасайды. Пароль **bcrypt** арқылы хэштеліп сақталады. Әдепкі рөл — `user`. `role: "admin"` беру үшін дұрыс `adminKey` (серверде `ADMIN_REGISTRATION_KEY`) қажет.',
            requestBody: {
                required: true, content: {
                    'application/json': {
                        schema: ref('RegisterRequest'),
                        examples: {
                            user: { summary: 'Қарапайым user', value: { name: 'Aruzhan', email: 'aruzhan@example.kz', password: 'StrongPass123' } },
                            admin: { summary: 'Admin (adminKey қажет)', value: { name: 'Admin', email: 'admin@example.kz', password: 'StrongPass123', role: 'admin', adminKey: 'secret-admin-key' } },
                        },
                    },
                },
            },
            responses: {
                201: ok('Тіркелді', { type: 'object', properties: { message: { type: 'string' }, user: ref('AuthUser') } }, { message: 'Тіркелу сәтті аяқталды', user: { id: 5, name: 'Aruzhan', email: 'aruzhan@example.kz', role: 'user' } }),
                ...R([400, 'BadRequest'], [403, 'Forbidden'], [409, 'Conflict']),
            },
        },
    },
    '/auth/login': {
        post: {
            tags: ['Auth'], summary: 'Жүйеге кіру (JWT алу)',
            description: 'Email мен парольді тексеріп, **JWT** қайтарады. Токенді Swagger-дегі **Authorize** батырмасына енгізіңіз немесе `Authorization: Bearer <token>` тақырыбымен жіберіңіз.',
            requestBody: { required: true, content: json(ref('LoginRequest'), { email: 'aruzhan@example.kz', password: 'StrongPass123' }) },
            responses: {
                200: ok('Сәтті кіру', ref('LoginResponse'), { token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoidXNlciIsInN1YiI6IjUifQ.xxxx', tokenType: 'Bearer', expiresIn: '1h', user: { id: 5, name: 'Aruzhan', email: 'aruzhan@example.kz', role: 'user' } }),
                ...R([400, 'BadRequest'], [401, 'Unauthorized'], [429, 'TooMany']),
            },
        },
    },
    '/auth/me': {
        get: {
            tags: ['Auth'], summary: 'Ағымдағы пайдаланушы', security: secured,
            description: 'Токен бойынша кіргендердің профилін қайтарады. Токен жоқ/жарамсыз болса — 401.',
            responses: { 200: ok('Профиль', { type: 'object', properties: { user: ref('AuthUser') } }, { user: { id: 5, name: 'Aruzhan', email: 'aruzhan@example.kz', role: 'user' } }), ...R([401, 'Unauthorized']) },
        },
    },
    '/auth/users/{id}/role': {
        patch: {
            tags: ['Auth'], summary: 'Пайдаланушыға рөл тағайындау (admin)', security: secured, parameters: [idParam],
            description: `Пайдаланушының рөлін \`admin\` немесе \`user\` етіп өзгертеді.${rolesNote}тек **admin**. Өз рөлін өзгертуге болмайды (409).`,
            requestBody: { required: true, content: json(ref('RoleRequest'), { role: 'admin' }) },
            responses: { 200: ok('Рөл жаңартылды', { type: 'object', properties: { message: { type: 'string' }, user: ref('AuthUser') } }, { message: 'Рөл жаңартылды', user: { id: 6, name: 'Bolat', email: 'bolat@example.kz', role: 'admin' } }), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound'], [409, 'Conflict']) },
        },
    },

    '/api/v1/health': {
        get: { tags: ['System'], summary: 'Сервер күйін тексеру', description: 'Токен қажет емес.', responses: { 200: ok('Сервер жұмыс істеуде', { type: 'object', properties: { status: { type: 'string' } } }, { status: 'ok' }) } },
    },

    '/api/v1/external/exchange-rates': {
        get: {
            tags: ['External API'], summary: 'Валюта бағамдары (сыртқы API)', security: secured,
            description: 'Сыртқы **open.er-api.com** қызметіне HTTP сұраныс жібереді, жауабын өңдеп қайтарады (5 минут кэш). Сыртқы қызмет қолжетімсіз болса: 503 (қосыла алмады), 504 (уақыт өтті), 502 (жарамсыз жауап).',
            parameters: [
                { name: 'base', in: 'query', schema: { type: 'string', default: 'KZT' }, example: 'KZT', description: 'Базалық валюта (3 әріп)' },
                { name: 'symbols', in: 'query', schema: { type: 'string', default: 'USD,EUR,RUB' }, example: 'USD,EUR,RUB', description: 'Үтірмен бөлінген валюта кодтары' },
            ],
            responses: { 200: ok('Бағамдар', ref('ExchangeRates'), { provider: 'open.er-api.com', base: 'KZT', updatedAt: 'Thu, 10 Dec 2026 00:02:31 +0000', cached: false, rates: { USD: 0.00195, EUR: 0.00167, RUB: 0.158 } }), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [503, 'ExternalDown']) },
        },
    },
    '/api/v1/vacancies/{id}/salary': {
        get: {
            tags: ['External API'], summary: 'Вакансия жалақысын басқа валютаға аудару', security: secured, parameters: [idParam, { name: 'currencies', in: 'query', schema: { type: 'string', default: 'USD,EUR,RUB' }, example: 'USD,EUR' }],
            description: 'Вакансияның жалақысын (KZT) сыртқы API-дан алынған бағам бойынша қалаған валютаға айналдырады: **өз дерекқорың + сыртқы сервис** біріктіріледі.',
            responses: { 200: ok('Аударылған жалақы', ref('SalaryConversion'), { vacancyId: 1, title: 'Node.js Developer', salary: 600000, currency: 'KZT', converted: { USD: 1170, EUR: 1002 }, rateSource: { provider: 'open.er-api.com', updatedAt: 'Thu, 10 Dec 2026 00:02:31 +0000', cached: false } }), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [404, 'NotFound'], [503, 'ExternalDown']) },
        },
    },

    // ---------- Вакансиялар (ерекше сүзгі) ----------
    '/api/v1/vacancies': {
        get: {
            tags: ['Vacancies'], summary: 'Вакансиялар тізімі (сүзгі + беттеу)', description: 'Токенсіз ашық. Жалпы санын `X-Total-Count` тақырыбынан алыңыз.',
            parameters: [
                { name: 'q', in: 'query', schema: { type: 'string' }, example: 'Node' }, { name: 'city', in: 'query', schema: { type: 'string' }, example: 'Астана' },
                { name: 'type', in: 'query', schema: { type: 'string', enum: ['full-time', 'part-time', 'remote', 'internship'] } },
                { name: 'minSalary', in: 'query', schema: { type: 'integer', minimum: 0 }, example: 300000 }, { name: 'companyId', in: 'query', schema: { type: 'integer' } },
                { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } }, { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
            ],
            responses: { 200: { description: 'Сәтті', headers: { 'X-Total-Count': { schema: { type: 'integer' } } }, content: json(arr('Vacancy'), [exampleVacancy]) }, ...R([400, 'BadRequest']) },
        },
        post: {
            tags: ['Vacancies'], summary: 'Вакансия жариялау', security: secured,
            description: `Жаңа вакансия жасайды.${rolesNote}**user** — тек өз компаниясына; **admin** — кез келгеніне.`,
            requestBody: { required: true, content: json(ref('VacancyInput'), { title: 'Node.js Developer', description: 'Express, REST API', salary: 600000, city: 'Астана', employmentType: 'full-time', experienceRequired: 2, category: 'IT', status: 'open', companyId: 1 }) },
            responses: { 201: { description: 'Жасалды', content: json(ref('Vacancy'), exampleVacancy) }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
        },
    },
    '/api/v1/vacancies/{id}': {
        get: { tags: ['Vacancies'], summary: 'Бір вакансия', description: 'Токенсіз ашық.', parameters: [idParam], responses: { 200: ok('Сәтті', ref('Vacancy'), exampleVacancy), ...R([400, 'BadRequest'], [404, 'NotFound']) } },
        put: {
            tags: ['Vacancies'], summary: 'Вакансияны өзгерту', security: secured, parameters: [idParam],
            description: `${rolesNote.trim()} вакансия жарияланған компанияның иесі немесе **admin**.`,
            requestBody: { required: true, content: json(ref('VacancyInput'), { title: 'Senior Node.js Developer', salary: 800000, companyId: 1 }) },
            responses: { 200: ok('Жаңартылды', ref('Vacancy'), exampleVacancy), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
        },
        delete: {
            tags: ['Vacancies'], summary: 'Вакансияны өшіру', security: secured, parameters: [idParam],
            description: `${rolesNote.trim()} компания иесі немесе **admin**.`,
            responses: { 204: { description: 'Өшірілді' }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
        },
    },
    '/api/v1/vacancies/{id}/applications': {
        get: {
            tags: ['Applications'], summary: 'Вакансияға келген өтініштер', security: secured, parameters: [idParam],
            description: `${rolesNote.trim()} вакансия компаниясының иесі немесе **admin**.`,
            responses: { 200: ok('Сәтті', arr('Application'), [exampleApplication]), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
        },
    },
    '/api/v1/companies/{id}/vacancies': {
        get: { tags: ['Companies'], summary: 'Компания вакансиялары', description: 'Токенсіз ашық.', parameters: [idParam], responses: { 200: ok('Сәтті', arr('Vacancy'), [exampleVacancy]), ...R([400, 'BadRequest'], [404, 'NotFound']) } },
    },

    // ---------- Өтініштер ----------
    '/api/v1/applications': {
        get: {
            tags: ['Applications'], summary: 'Өтініштер тізімі', security: secured,
            description: `${rolesNote.trim()} **admin** — барлығын; **user** — өзі жіберген және өз компаниясына келген өтініштерді ғана көреді.`,
            parameters: [
                { name: 'status', in: 'query', schema: { type: 'string', enum: ['Қаралуда', 'Қабылданды', 'Бас тартылды'] } },
                { name: 'vacancyId', in: 'query', schema: { type: 'integer' } }, { name: 'resumeId', in: 'query', schema: { type: 'integer' } },
            ],
            responses: { 200: ok('Сәтті', arr('Application'), [exampleApplication]), ...R([400, 'BadRequest'], [401, 'Unauthorized']) },
        },
        post: {
            tags: ['Applications'], summary: 'Өтініш жіберу', security: secured,
            description: `${rolesNote.trim()} **user** тек өз резюмесімен жібере алады. Жабық вакансияға немесе қайталанған өтінішке — 409.`,
            requestBody: { required: true, content: json(ref('ApplicationInput'), { vacancyId: 1, resumeId: 1, coverLetter: 'Сәлеметсіз бе!' }) },
            responses: { 201: { description: 'Жасалды', content: json(ref('Application'), exampleApplication) }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound'], [409, 'Conflict']) },
        },
    },
    '/api/v1/applications/{id}': {
        get: { tags: ['Applications'], summary: 'Бір өтініш', security: secured, parameters: [idParam], description: `${rolesNote.trim()} өтініш беруші, компания иесі немесе **admin**.`, responses: { 200: ok('Сәтті', ref('Application'), exampleApplication), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) } },
        delete: { tags: ['Applications'], summary: 'Өтінішті қайтарып алу', security: secured, parameters: [idParam], description: `${rolesNote.trim()} өтінішті жіберген адам немесе **admin**.`, responses: { 204: { description: 'Өшірілді' }, ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) } },
    },
    '/api/v1/applications/{id}/status': {
        patch: {
            tags: ['Applications'], summary: 'Өтініш статусын өзгерту', security: secured, parameters: [idParam],
            description: `${rolesNote.trim()} вакансияны жариялаған компанияның иесі немесе **admin**.`,
            requestBody: { required: true, content: json(ref('StatusInput'), { status: 'Қабылданды' }) },
            responses: { 200: ok('Жаңартылды', ref('Application'), { ...exampleApplication, status: 'Қабылданды' }), ...R([400, 'BadRequest'], [401, 'Unauthorized'], [403, 'Forbidden'], [404, 'NotFound']) },
        },
    },

    ...crudPaths('companies', {
        tag: 'Companies', schema: 'Company', input: 'CompanyInput', example: exampleCompany,
        inputExample: { name: 'Astana Tech', description: 'IT аутсорсинг компаниясы', industry: 'IT', city: 'Астана', website: 'https://astanatech.example.kz' },
        listPublic: true, readPublic: true,
        listSummary: 'Компаниялар тізімі', listDescription: 'Токенсіз ашық.',
        createSummary: 'Компания тіркеу', createDescription: `Бір пайдаланушыға бір компания.${rolesNote}**user** тек өз атына (\`userId\` берілмесе — өз id-сі); басқа userId берсе — 403.`,
        getSummary: 'Бір компания', getDescription: 'Токенсіз ашық.',
        updateSummary: 'Компанияны өзгерту', updateDescription: `${rolesNote.trim()} компания иесі немесе **admin**.`,
        deleteSummary: 'Компанияны өшіру', deleteDescription: `${rolesNote.trim()} компания иесі немесе **admin**.`,
    }),
    ...crudPaths('resumes', {
        tag: 'Resumes', schema: 'Resume', input: 'ResumeInput', example: exampleResume,
        inputExample: { position: 'Junior Backend Developer', skills: 'Node.js, Express, SQL', experienceYears: 1, education: 'Информатика', expectedSalary: 350000, city: 'Алматы' },
        listSummary: 'Резюмелер тізімі', listDescription: `${rolesNote.trim()} **admin** — барлығы; **user** — тек өз резюмелері.`,
        createSummary: 'Резюме жасау', createDescription: `${rolesNote.trim()} **user** тек өз атына (userId берілмесе — өз id-сі).`,
        getSummary: 'Бір резюме', getDescription: `${rolesNote.trim()} резюме иесі немесе **admin**.`,
        updateSummary: 'Резюмені өзгерту', updateDescription: `${rolesNote.trim()} резюме иесі немесе **admin**.`,
        deleteSummary: 'Резюмені өшіру', deleteDescription: `${rolesNote.trim()} резюме иесі немесе **admin**.`,
    }),
    ...crudPaths('users', {
        tag: 'Users', schema: 'User', input: 'UserInput', example: exampleUser,
        inputExample: { name: 'Ержан', email: 'erzhan@example.kz', role: 'jobseeker', city: 'Астана' },
        listSummary: 'Пайдаланушылар тізімі (admin)', listDescription: `${rolesNote.trim()} тек **admin**. \`passwordHash\` ешқашан қайтарылмайды.`,
        createSummary: 'Пайдаланушы профилін қосу (admin)', createDescription: `${rolesNote.trim()} тек **admin**. Парольмен тіркелу үшін \`/auth/register\` қолданыңыз.`,
        getSummary: 'Бір пайдаланушы', getDescription: `${rolesNote.trim()} өзінің профилі немесе **admin**.`,
        updateSummary: 'Профильді өзгерту', updateDescription: `${rolesNote.trim()} өзінің профилі немесе **admin**.`,
        deleteSummary: 'Аккаунтты өшіру', deleteDescription: `${rolesNote.trim()} өзінің аккаунты немесе **admin**.`,
    }),
};

module.exports = {
    openapi: '3.0.3',
    info: {
        title: 'JobSpace REST API',
        version: '2.0.0',
        description: [
            'Жұмыс іздеу порталының қауіпсіз REST API-і (Node.js + Express + SQLite).',
            '',
            '**Аутентификация:** `POST /auth/register` → `POST /auth/login` → токенді **Authorize** батырмасына енгізіңіз (`Bearer` префиксінсіз).',
            '',
            '**Рөлдер (RBAC):** `admin` — барлық ресурстарды басқарады; `user` — тек өз ресурстарын көреді және басқарады.',
            '',
            '**Қателер:** 400 валидация, 401 токен жоқ/жарамсыз, 403 рұқсат жоқ, 404 табылмады, 409 қайшылық, 429 тым жиі, 5xx сервер/сыртқы қызмет.',
        ].join('\n'),
    },
    servers: [{ url: '/', description: 'Ағымдағы сервер' }],
    tags: [
        { name: 'Auth', description: 'Тіркелу, кіру, рөлдер' }, { name: 'External API', description: 'Сыртқы валюта қызметімен интеграция' },
        { name: 'Vacancies' }, { name: 'Companies' }, { name: 'Resumes' }, { name: 'Applications' }, { name: 'Users' }, { name: 'System' },
    ],
    paths,
    components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'POST /auth/login жауабындағы `token` мәні' } },
        schemas,
        responses,
    },
};
