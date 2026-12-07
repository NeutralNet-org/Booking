import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';

describe('Batch 8 (Phases 15 & 16): Standalone Deployment Export Engine, Security Hardening, TTL Cache & Grand Finale Doctor', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p1516.${runId}@bwc-test.com`;
  const venueSlug = `export-studio-${runId}`;

  let merchantToken = '';
  let venueId = '';

  beforeAll(async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'Export & Security Architect',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `Aether Export Studio ${runId}`,
        slug: venueSlug,
        industryPack: 'BARBERSHOP',
        currency: 'USD',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
  }, 90000);

  afterAll(async () => {
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Generates complete Standalone Deployment Manifest (Dockerfile, docker-compose, Nginx/Caddy VPS, cPanel Passenger, Vercel)', async () => {
    const res = await request(app)
      .get(`/api/v1/venues/${venueId}/export/manifest`)
      .set('Authorization', `Bearer ${merchantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.venueSlug).toBe(venueSlug);
    expect(res.body.fileCount).toBe(6);

    const filenames = res.body.files.map((f: { filename: string }) => f.filename);
    expect(filenames).toEqual(
      expect.arrayContaining([
        'Dockerfile',
        'docker-compose.yml',
        'deploy-vps.sh',
        '.htaccess',
        'vercel.json',
        'venue-manifest.json',
      ])
    );

    const vpsScript = res.body.files.find(
      (f: { filename: string }) => f.filename === 'deploy-vps.sh'
    );
    expect(vpsScript.content).toContain('Caddyfile');
    expect(vpsScript.content).toContain('proxy_pass http://127.0.0.1:5000');
  });

  it('2. Exports a valid PKZIP binary archive via GET /api/v1/venues/:venueId/export/zip', async () => {
    const zipRes = await request(app)
      .get(`/api/v1/venues/${venueId}/export/zip`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(zipRes.status).toBe(200);
    expect(zipRes.headers['content-type']).toContain('application/zip');
    expect(zipRes.headers['content-disposition']).toContain(
      `bwc-standalone-${venueSlug}.zip`
    );

    const zipBuf = zipRes.body as Buffer;
    expect(Buffer.isBuffer(zipBuf)).toBe(true);
    expect(zipBuf.length).toBeGreaterThan(500);
    // Verify PKZIP Local File Header signature 0x04034b50 ("PK\x03\x04")
    expect(zipBuf[0]).toBe(0x50);
    expect(zipBuf[1]).toBe(0x4b);
    expect(zipBuf[2]).toBe(0x03);
    expect(zipBuf[3]).toBe(0x04);
    expect(zipBuf.toString('utf-8')).toContain('Dockerfile');
    expect(zipBuf.toString('utf-8')).toContain('docker-compose.yml');
  });

  it('3. Sanitizes XSS payloads in request bodies and sets Helmet security & RateLimit headers', async () => {
    const patchRes = await request(app)
      .patch(`/api/v1/venues/${venueId}`)
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        tagline: 'Clean Barber Tagline <script>alert("xss")</script> javascript:evil()',
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.venue.tagline).not.toContain('<script>');
    expect(patchRes.body.venue.tagline).not.toContain('javascript:');
    expect(patchRes.body.venue.tagline).toContain('Clean Barber Tagline');

    // Verify Helmet security headers
    expect(patchRes.headers['x-content-type-options']).toBe('nosniff');
    expect(patchRes.headers['x-frame-options']).toBe('SAMEORIGIN');

    // Verify Rate Limiter headers on /api/v1/auth
    const authRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${merchantToken}`);
    expect(authRes.headers['x-ratelimit-limit']).toBeTruthy();
    expect(authRes.headers['x-ratelimit-remaining']).toBeTruthy();
  });

  it('4. Serves Venue Storefront from In-Memory/DB TTL Cache on repeat lookups and records Security Audit Logs', async () => {
    // First lookup populates cache
    const first = await request(app).get(`/api/v1/venues/slug/${venueSlug}`);
    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);

    // Second lookup hits TTL cache
    const second = await request(app).get(`/api/v1/venues/slug/${venueSlug}`);
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);

    // Verify AuditLog trail
    const auditRes = await request(app)
      .get(`/api/v1/venues/${venueId}/audit-logs`)
      .set('Authorization', `Bearer ${merchantToken}`);

    expect(auditRes.status).toBe(200);
    expect(auditRes.body.auditLogs.length).toBeGreaterThanOrEqual(2);
    const actions = auditRes.body.auditLogs.map((a: { action: string }) => a.action);
    expect(actions).toContain('VENUE_CREATED');
    expect(actions).toContain('STANDALONE_ZIP_EXPORTED');
  });
});
