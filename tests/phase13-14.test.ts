import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/lib/prisma';

describe('Batch 7 (Phases 13 & 14): 5 Turnkey Industry Starter Packs & Google Gemini AI Appointment Concierge', () => {
  const runId = Date.now().toString(36);
  const merchantEmail = `merchant.p1314.${runId}@bwc-test.com`;
  const venueSlug = `tattoo-ai-${runId}`;

  let merchantToken = '';
  let venueId = '';

  beforeAll(async () => {
    await prisma.$connect();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: merchantEmail,
      password: 'Password123!',
      fullName: 'AI Studio Founder',
      role: 'MERCHANT',
    });
    merchantToken = regRes.body.token;

    const venueRes = await request(app)
      .post('/api/v1/venues')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        name: `NeoTokyo Tattoo & Piercing ${runId}`,
        slug: venueSlug,
        industryPack: 'TATTOO_PIERCING',
        currency: 'USD',
        seedPackDefaults: true,
      });

    venueId = venueRes.body.venue.id;
  }, 90000);

  afterAll(async () => {
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { email: merchantEmail } });
  });

  it('1. Exposes all 5 Turnkey Industry Starter Packs via GET /api/v1/venues/industry-packs with deposit & buffer rules', async () => {
    const res = await request(app).get('/api/v1/venues/industry-packs');

    expect(res.status).toBe(200);
    expect(res.body.packs.length).toBe(5);
    const packKeys = res.body.packs.map((p: { key: string }) => p.key);
    expect(packKeys).toEqual(
      expect.arrayContaining([
        'TATTOO_PIERCING',
        'BARBERSHOP',
        'HAIR_BEAUTY_SALON',
        'SPA_WELLNESS',
        'NAIL_AESTHETICS',
      ])
    );

    const tattooPack = res.body.packs.find((p: { key: string }) => p.key === 'TATTOO_PIERCING');
    expect(tattooPack.depositType).toBe('PERCENTAGE');
    expect(tattooPack.depositValue).toBe(30);
    expect(tattooPack.services.length).toBeGreaterThanOrEqual(3);
  });

  it('2. Recommends the appropriate service, duration, specialist, and deposit via POST /api/v1/ai/recommend-service', async () => {
    const recRes = await request(app)
      .post('/api/v1/ai/recommend-service')
      .send({
        venueId,
        customerPrompt:
          'I want a large custom shoulder wolf tattoo with heavy blackwork shading and a half-day session',
      });

    expect(recRes.status).toBe(200);
    expect(recRes.body.recommendation.recommendedServiceId).toBeTruthy();
    expect(recRes.body.recommendation.recommendedServiceName).toContain('Custom Tattoo');
    expect(recRes.body.recommendation.estimatedDurationMin).toBeGreaterThanOrEqual(60);
    expect(recRes.body.recommendation.depositRequired).toBeGreaterThan(0);
    expect(recRes.body.recommendation.conciergeAdvice).toBeTruthy();
  });

  it('3. Analyzes client intake notes for allergies, skin sensitivities, and complexity via POST /api/v1/ai/analyze-intake', async () => {
    const analysisRes = await request(app)
      .post('/api/v1/ai/analyze-intake')
      .send({
        venueId,
        intakeNotes:
          'Client has a latex allergy and sensitive skin with mild eczema; requesting a ribcage cover-up sleeve with dark shading.',
      });

    expect(analysisRes.status).toBe(200);
    expect(analysisRes.body.analysis.complexityLevel).toBe('HIGH_COMPLEXITY');
    expect(analysisRes.body.analysis.recommendedExtraBufferMin).toBeGreaterThanOrEqual(10);
    expect(analysisRes.body.analysis.allergyOrHealthFlags.length).toBeGreaterThanOrEqual(2);
    expect(analysisRes.body.analysis.staffPrepChecklist.length).toBeGreaterThanOrEqual(2);
    expect(analysisRes.body.analysis.summaryForSpecialist).toBeTruthy();
  });
});
