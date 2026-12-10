// Іске қосу: npm test   (сыртқы API mock-серверге ауыстырылады, интернет қажет емес)
const os = require('os');
const path = require('path');
const http = require('http');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_FILE = path.join(os.tmpdir(), `jobspace-test-${process.pid}.db`);
process.env.JWT_SECRET = 'test-secret';
process.env.ADMIN_REGISTRATION_KEY = 'test-admin-key';
process.env.EXCHANGE_CACHE_TTL_SECONDS = '0';

let server, mock, base, mockMode = 'ok';
const call = async (method, url, { token, body } = {}) => {
    const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
};
const register = (name, email, extra = {}) => call('POST', '/auth/register', { body: { name, email, password: 'StrongPass123', ...extra } });
const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: 'StrongPass123' } })).body.token;

let adminToken, aliceToken, bobToken, alice, bob, companyId, vacancyId, aliceResume, bobResume, appId;

before(async () => {
    mock = http.createServer((req, res) => {
        if (mockMode === 'error') { res.writeHead(500); return res.end('boom'); }
        if (mockMode === 'badjson') { res.writeHead(200); return res.end('<html>nope</html>'); }
        if (mockMode === 'slow') return; // жауап бермейді -> timeout
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ result: 'success', base_code: 'KZT', time_last_update_utc: 'Thu, 10 Dec 2026 00:00:00 +0000', rates: { KZT: 1, USD: 0.002, EUR: 0.0017, RUB: 0.16 } }));
    });
    await new Promise((r) => mock.listen(0, r));
    process.env.EXCHANGE_API_URL = `http://127.0.0.1:${mock.address().port}/v6/latest`;
    process.env.EXTERNAL_TIMEOUT_MS = '300';

    const app = require('../server');
    await require('../auth-utils').ready;
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); mock.close(); });

// ---------- 2.1 Аутентификация ----------
test('register: 201, пароль хэштеледі, рөл = user', async () => {
    const r = await register('Alice', 'alice@test.kz');
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'user');
    alice = r.body.user;
    const { get } = require('../database');
    const row = await get('SELECT passwordHash FROM users WHERE email = ?', ['alice@test.kz']);
    assert.match(row.passwordHash, /^\$2[aby]\$12\$/); // bcrypt
});
test('register: қайталанған email -> 409, қате деректер -> 400', async () => {
    assert.equal((await register('Alice', 'alice@test.kz')).status, 409);
    assert.equal((await call('POST', '/auth/register', { body: { name: 'X', email: 'bad', password: '1' } })).status, 400);
});
test('register admin: қате adminKey -> 403, дұрыс -> 201', async () => {
    assert.equal((await register('Evil', 'evil@test.kz', { role: 'admin', adminKey: 'wrong' })).status, 403);
    const r = await register('Root', 'root@test.kz', { role: 'admin', adminKey: 'test-admin-key' });
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'admin');
});
test('login: токен қайтады; қате пароль -> 401', async () => {
    const r = await call('POST', '/auth/login', { body: { email: 'alice@test.kz', password: 'StrongPass123' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.token.split('.').length, 3);
    assert.equal((await call('POST', '/auth/login', { body: { email: 'alice@test.kz', password: 'WrongPass123' } })).status, 401);
    adminToken = await login('root@test.kz');
    aliceToken = r.body.token;
    bob = (await register('Bob', 'bob@test.kz')).body.user;
    bobToken = await login('bob@test.kz');
});
test('қорғалған endpoint: токен жоқ / жарамсыз -> 401, жарамды -> 200', async () => {
    assert.equal((await call('GET', '/auth/me')).status, 401);
    assert.equal((await call('GET', '/auth/me', { token: 'abc.def.ghi' })).status, 401);
    const jwt = require('jsonwebtoken');
    const expired = jwt.sign({ role: 'user' }, 'test-secret', { subject: String(alice.id), expiresIn: -10 });
    assert.equal((await call('GET', '/auth/me', { token: expired })).status, 401);
    const forged = jwt.sign({ role: 'admin' }, 'other-secret', { subject: String(alice.id) });
    assert.equal((await call('GET', '/auth/me', { token: forged })).status, 401);
    const me = await call('GET', '/auth/me', { token: aliceToken });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'alice@test.kz');
});

// ---------- 2.2 RBAC ----------
test('user admin-endpoint-ке кіре алмайды (403), admin кіреді және passwordHash жоқ', async () => {
    assert.equal((await call('GET', '/api/v1/users', { token: aliceToken })).status, 403);
    const r = await call('GET', '/api/v1/users', { token: adminToken });
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 3);
    assert.ok(r.body.every((u) => !('passwordHash' in u)));
});
test('рөл тағайындау: user -> 403, admin -> 200, өзін өзгерту -> 409; ескі токен рөлі жарамсыз болады', async () => {
    assert.equal((await call('PATCH', `/auth/users/${bob.id}/role`, { token: aliceToken, body: { role: 'admin' } })).status, 403);
    assert.equal((await call('PATCH', `/auth/users/${bob.id}/role`, { token: adminToken, body: { role: 'superman' } })).status, 400);
    assert.equal((await call('PATCH', '/auth/users/99999/role', { token: adminToken, body: { role: 'admin' } })).status, 404);
    const root = (await call('GET', '/auth/me', { token: adminToken })).body.user;
    assert.equal((await call('PATCH', `/auth/users/${root.id}/role`, { token: adminToken, body: { role: 'user' } })).status, 409);
    const r = await call('PATCH', `/auth/users/${bob.id}/role`, { token: adminToken, body: { role: 'admin' } });
    assert.equal(r.status, 200);
    assert.equal((await call('GET', '/api/v1/users', { token: bobToken })).status, 401); // токендегі рөл ескірді
    bobToken = await login('bob@test.kz');
    assert.equal((await call('GET', '/api/v1/users', { token: bobToken })).status, 200); // жаңа токен admin
    await call('PATCH', `/auth/users/${bob.id}/role`, { token: adminToken, body: { role: 'user' } });
    bobToken = await login('bob@test.kz');
});
test('ownership: компания/вакансия — тек иесі немесе admin', async () => {
    let r = await call('POST', '/api/v1/companies', { token: aliceToken, body: { name: 'Alice LLP', description: 'Test company' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.userId, alice.id);
    companyId = r.body.id;
    assert.equal((await call('POST', '/api/v1/companies', { token: bobToken, body: { name: 'Fake', description: 'x', userId: alice.id } })).status, 403);

    const vac = { title: 'Node.js Dev', salary: 600000, companyId, experienceRequired: 1 };
    assert.equal((await call('POST', '/api/v1/vacancies', { token: bobToken, body: vac })).status, 403);
    assert.equal((await call('POST', '/api/v1/vacancies', { body: vac })).status, 401);
    r = await call('POST', '/api/v1/vacancies', { token: aliceToken, body: vac });
    assert.equal(r.status, 201);
    vacancyId = r.body.id;
    assert.equal((await call('PUT', `/api/v1/vacancies/${vacancyId}`, { token: bobToken, body: { ...vac, salary: 1 } })).status, 403);
    assert.equal((await call('DELETE', `/api/v1/vacancies/${vacancyId}`, { token: bobToken })).status, 403);
    assert.equal((await call('PUT', `/api/v1/vacancies/${vacancyId}`, { token: adminToken, body: { ...vac, salary: 700000 } })).body.salary, 700000);
    assert.equal((await call('GET', `/api/v1/vacancies/${vacancyId}`)).status, 200); // ашық оқу
});
test('резюме: user тек өзінікін көреді; өтініштер иелік бойынша', async () => {
    const body = { position: 'Dev', skills: 'JS', experienceYears: 2 };
    aliceResume = (await call('POST', '/api/v1/resumes', { token: aliceToken, body })).body;
    bobResume = (await call('POST', '/api/v1/resumes', { token: bobToken, body })).body;
    assert.equal((await call('POST', '/api/v1/resumes', { token: bobToken, body: { ...body, userId: alice.id } })).status, 403);
    assert.equal((await call('GET', `/api/v1/resumes/${aliceResume.id}`, { token: bobToken })).status, 403);
    const list = await call('GET', '/api/v1/resumes', { token: bobToken });
    assert.deepEqual(list.body.map((x) => x.id), [bobResume.id]);
    assert.ok((await call('GET', '/api/v1/resumes', { token: adminToken })).body.length >= 2);

    assert.equal((await call('POST', '/api/v1/applications', { token: bobToken, body: { vacancyId, resumeId: aliceResume.id } })).status, 403);
    const app = await call('POST', '/api/v1/applications', { token: bobToken, body: { vacancyId, resumeId: bobResume.id } });
    assert.equal(app.status, 201);
    appId = app.body.id;
    assert.equal((await call('POST', '/api/v1/applications', { token: bobToken, body: { vacancyId, resumeId: bobResume.id } })).status, 409);
    // Bob (applicant) статусты өзгерте алмайды, Alice (компания иесі) өзгерте алады
    assert.equal((await call('PATCH', `/api/v1/applications/${appId}/status`, { token: bobToken, body: { status: 'Қабылданды' } })).status, 403);
    assert.equal((await call('PATCH', `/api/v1/applications/${appId}/status`, { token: aliceToken, body: { status: 'Қабылданды' } })).body.status, 'Қабылданды');
    // Көру: екі тарап көреді, бөгде адам көрмейді
    await register('Carol', 'carol@test.kz');
    const carolToken = await login('carol@test.kz');
    assert.equal((await call('GET', `/api/v1/applications/${appId}`, { token: carolToken })).status, 403);
    assert.equal((await call('GET', '/api/v1/applications', { token: carolToken })).body.length, 0);
    assert.equal((await call('GET', '/api/v1/applications', { token: aliceToken })).body.length, 1);
    assert.equal((await call('GET', `/api/v1/vacancies/${vacancyId}/applications`, { token: bobToken })).status, 403);
    assert.equal((await call('GET', `/api/v1/vacancies/${vacancyId}/applications`, { token: aliceToken })).status, 200);
});
test('lab7 жазу маршруттары: токенсіз 401, user 403', async () => {
    const v = { title: 'X1', salary: 1, companyId };
    assert.equal((await call('POST', '/api/v1/lab7/sequelize/vacancies', { body: v })).status, 401);
    assert.equal((await call('POST', '/api/v1/lab7/sequelize/vacancies', { token: aliceToken, body: v })).status, 403);
    assert.equal((await call('GET', '/api/v1/lab7/sequelize/vacancies')).status, 200);
});

// ---------- 2.3 Сыртқы API ----------
test('сыртқы API: токен қажет, бағамдар және жалақыны аудару', async () => {
    assert.equal((await call('GET', '/api/v1/external/exchange-rates')).status, 401);
    const r = await call('GET', '/api/v1/external/exchange-rates?symbols=USD,EUR', { token: aliceToken });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.rates, { USD: 0.002, EUR: 0.0017 });
    const s = await call('GET', `/api/v1/vacancies/${vacancyId}/salary?currencies=USD`, { token: aliceToken });
    assert.equal(s.status, 200);
    assert.equal(s.body.converted.USD, 1400); // 700000 * 0.002
    assert.equal((await call('GET', '/api/v1/vacancies/99999/salary', { token: aliceToken })).status, 404);
    assert.equal((await call('GET', '/api/v1/external/exchange-rates?symbols=ZZZ', { token: aliceToken })).status, 400);
    assert.equal((await call('GET', '/api/v1/external/exchange-rates?symbols=1', { token: aliceToken })).status, 400);
});
test('сыртқы API қолжетімсіз: 500 -> 502, жарамсыз JSON -> 502, timeout -> 504, өшірілген сервер -> 503', async () => {
    mockMode = 'error';
    assert.equal((await call('GET', '/api/v1/external/exchange-rates', { token: aliceToken })).status, 502);
    mockMode = 'badjson';
    assert.equal((await call('GET', '/api/v1/external/exchange-rates', { token: aliceToken })).status, 502);
    mockMode = 'slow';
    assert.equal((await call('GET', '/api/v1/external/exchange-rates', { token: aliceToken })).status, 504);
    mock.closeAllConnections?.();
    await new Promise((r) => mock.close(r));
    const down = await call('GET', `/api/v1/vacancies/${vacancyId}/salary`, { token: aliceToken });
    assert.equal(down.status, 503);
    assert.match(down.body.message, /қолжетімсіз/);
});

// ---------- 2.5 Қателер ----------
test('қателер: 400, 404, 500 және Swagger', async () => {
    assert.equal((await call('POST', '/api/v1/vacancies', { token: aliceToken, body: { title: 'A', salary: -5, companyId } })).status, 400);
    assert.equal((await call('GET', '/api/v1/vacancies/99999')).status, 404);
    assert.equal((await call('GET', '/api/v1/vacancies/abc')).status, 400);
    assert.equal((await call('GET', '/api/v1/lab8/crash')).status, 500);
    const spec = await fetch(base + '/api-docs.json').then((r) => r.json());
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.components.securitySchemes.bearerAuth);
    assert.equal((await fetch(base + '/api-docs/')).status, 200);
});
