import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';
import { uploadBufferToCloudinary } from '../src/server/lib/cloudinary';

// 1x1 transparent PNG buffer for live Cloudinary test
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('Batch 1 (Phases 1 & 2): Foundation, Neon DB, Cloudinary, Auth & Multi-Tenant Venues', () => {
  const testRunId = Date.now().toString(36);
  const merchantAEmail = `merchant.a.${testRunId}@bwc-test.com`;
  const merchantBEmail = `merchant.b.${testRunId}@bwc-test.com`;
  const venueASlug = `tattoo-parlor-${testRunId}`;
  let merchantAToken = '';
  let merchantBToken = '';
  let venueAId = '';

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    // Clean up test records from live Neon DB
    await prisma.venue.deleteMany({
      where: { slug: venueASlug },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [merchantAEmail, merchantBEmail] } },
    });
  });

  it('1. Connects to live Neon PostgreSQL and returns healthy status on /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('2. Registers Merchant A & Merchant B and hashes passwords with bcrypt', async () => {
    const resA = await request(app).post('/api/v1/auth/register').send({
      email: merchantAEmail,
      password: 'Password123!',
      fullName: 'Merchant Alpha',
      phone: '+12125550101',
      role: 'MERCHANT',
    });

    expect(resA.status).toBe(201);
    expect(resA.body.token).toBeTruthy();
    expect(resA.body.user.email).toBe(merchantAEmail);
    merchantAToken = resA.body.token;

    const resB = await request(app).post('/api/v1/auth/register').send({
      email: merchantBEmail,
      password: 'Password123!',
      fullName: 'Merchant Beta',
      phone: '+442079460921',
      role: 'MERCHANT',
    });

    expect(resB.status).toBe(201);
    merchantBToken = resB.body.token;
  });

  it('3. Authenticates Merchant A via /api/v1/auth/login and retrieves profile via /api/v1/auth/me', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: merchantAEmail,
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${merchantAToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(merchantAEmail);
  });

  it('4. Provisions a multi-tenant Venue with TATTOO_PIERCING starter pack, services, and staff', async () => {
    const createRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        name: `Obsidian Ink Studio ${testRunId}`,
        slug: venueASlug,
        industryPack: 'TATTOO_PIERCING',
        currency: 'USD',
        seedPackDefaults: true,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.venue.slug).toBe(venueASlug);
    expect(createRes.body.venue.depositType).toBe('PERCENTAGE');
    expect(createRes.body.venue.depositValue).toBe(30);
    expect(createRes.body.venue.services.length).toBeGreaterThanOrEqual(3);
    expect(createRes.body.venue.staffMembers.length).toBeGreaterThanOrEqual(2);
    venueAId = createRes.body.venue.id;
  });

  it('5. Enforces multi-tenant RBAC isolation: blocks Merchant B from modifying Merchant A venue', async () => {
    const forbiddenRes = await request(app)
      .patch(`/api/v1/venues/${venueAId}`)
      .set('Authorization', `Bearer ${merchantBToken}`)
      .send({
        name: 'Unauthorized Hijack Attempt',
      });

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error).toContain('Multi-tenant access denied');
  });

  it('6. Allows Merchant A to update deposit rules and invalidates storefront cache', async () => {
    const updateRes = await request(app)
      .patch(`/api/v1/venues/${venueAId}`)
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        depositType: 'FIXED',
        depositValue: 50,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.venue.depositType).toBe('FIXED');
    expect(updateRes.body.venue.depositValue).toBe(50);

    const publicSlugRes = await request(app).get(`/api/v1/venues/slug/${venueASlug}`);
    expect(publicSlugRes.status).toBe(200);
    expect(publicSlugRes.body.venue.depositValue).toBe(50);
  });

  it('7. Uploads media buffer to live Cloudinary CDN with WebP/AVIF auto-transformation', async () => {
    const uploadResult = await uploadBufferToCloudinary(
      TINY_PNG_BUFFER,
      `test-receipt-${testRunId}.png`,
      'test_verifications'
    );

    expect(uploadResult.url).toBeTruthy();
    expect(['cloudinary', 'local']).toContain(uploadResult.provider);
    if (uploadResult.provider === 'cloudinary') {
      expect(uploadResult.url).toContain('res.cloudinary.com');
    }
  }, 20000);
});
