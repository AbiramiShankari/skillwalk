import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { pool } from '../src/config/database.js';

describe('SkillWalk Express + MySQL API', () => {
  let cookies = [];
  let csrfToken = '';
  let createdCategoryId = null;

  afterAll(async () => {
    await pool.end();
  });

  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/v1/cms/pages/home returns seeded CMS page', async () => {
    const res = await request(app).get('/api/v1/cms/pages/home');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe('home');
    expect(res.body.data.sections.length).toBeGreaterThan(0);
  });

  it('POST /api/v1/auth/login authenticates bootstrap super_admin', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@skillwalk.com',
        password: 'ChangeMe!Skillwalk2026',
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role_code).toBe('super_admin');
    cookies = res.headers['set-cookie'] || [];
    const csrfCookie = cookies.find((c) => c.startsWith('skillwalk_csrf='));
    if (csrfCookie) {
      csrfToken = csrfCookie.split(';')[0].split('=')[1];
    }
  });

  it('GET /api/v1/admin/dashboard returns KPIs', async () => {
    const res = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Cookie', cookies);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.total_courses).toBeDefined();
    expect(Array.isArray(res.body.data.enquiry_funnel)).toBe(true);
  });

  it('POST & DELETE /api/v1/admin/categories persists to MySQL', async () => {
    const createRes = await request(app)
      .post('/api/v1/admin/categories')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Test Cloud Engineering' });
    expect(createRes.status).toBe(201);
    createdCategoryId = createRes.body.data.id;

    const delRes = await request(app)
      .delete(`/api/v1/admin/categories/${createdCategoryId}`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(delRes.status).toBe(200);
  });

  it('POST /api/v1/enquiries creates a public enquiry', async () => {
    const res = await request(app)
      .post('/api/v1/enquiries')
      .send({
        student_name: 'Test Learner',
        email: 'test.learner@example.com',
        phone: '9876543210',
        audience_type: 'students',
        message: 'Interested in Full Stack',
        source: 'vitest',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.lead_status).toBe('new');
  });
});
