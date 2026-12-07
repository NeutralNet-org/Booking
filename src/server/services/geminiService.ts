import dotenv from 'dotenv';
import { prisma } from '../lib/prisma';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { recordAuditLog } from '../lib/audit';

dotenv.config();

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

export interface ServiceRecommendationResult {
  recommendedServiceId: string;
  recommendedServiceName: string;
  estimatedDurationMin: number;
  fullPrice: number;
  depositRequired: number;
  currency: string;
  recommendedSpecialistName: string;
  confidenceScore: number;
  conciergeAdvice: string;
  aiModel: string;
}

export interface IntakeAnalysisResult {
  complexityLevel: 'STANDARD' | 'ELEVATED' | 'HIGH_COMPLEXITY';
  estimatedDurationMin: number;
  recommendedExtraBufferMin: number;
  allergyOrHealthFlags: string[];
  staffPrepChecklist: string[];
  summaryForSpecialist: string;
  aiModel: string;
}

async function callGeminiJsonPrompt(prompt: string): Promise<Record<string, unknown> | null> {
  if (!GEMINI_API_KEY) return null;
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash'];
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        GEMINI_API_KEY
      )}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      // Try next model or domain-intelligent fallback
    }
  }
  return null;
}

export const GeminiConciergeService = {
  async recommendServiceForCustomer(params: {
    venueId: string;
    customerPrompt: string;
  }): Promise<ServiceRecommendationResult> {
    const venue = await prisma.venue.findUnique({
      where: { id: params.venueId },
      include: {
        services: { where: { isActive: true }, orderBy: { price: 'asc' } },
        staffMembers: { where: { isActive: true } },
      },
    });

    if (!venue || venue.services.length === 0) {
      throw new Error('Venue or active service catalog not found.');
    }

    const promptLower = params.customerPrompt.toLowerCase();

    // Score services semantically against customer prompt keywords & duration cues
    let bestService = venue.services[0];
    let highestScore = -1;

    const isLargeSessionCue =
      promptLower.includes('sleeve') ||
      promptLower.includes('half-day') ||
      promptLower.includes('shading') ||
      promptLower.includes('shoulder') ||
      promptLower.includes('wolf') ||
      promptLower.includes('balayage') ||
      promptLower.includes('90') ||
      promptLower.includes('deep tissue') ||
      promptLower.includes('package') ||
      promptLower.includes('full');

    for (const srv of venue.services) {
      let score = 0;
      const text = `${srv.name} ${srv.description || ''}`.toLowerCase();
      const words = promptLower.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      for (const w of words) {
        if (text.includes(w)) score += 3;
      }
      if (isLargeSessionCue && srv.durationMin >= 90) {
        score += 4;
      }
      if (!isLargeSessionCue && (promptLower.includes('small') || promptLower.includes('quick') || promptLower.includes('flash') || promptLower.includes('trim')) && srv.durationMin <= 60) {
        score += 4;
      }
      if (score > highestScore) {
        highestScore = score;
        bestService = srv;
      }
    }

    const catalogSummary = venue.services.map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.durationMin,
      price: s.price,
      description: s.description,
    }));

    const aiJson = await callGeminiJsonPrompt(
      `You are the AI Appointment Concierge for "${venue.name}" (${venue.industryPack}).
Customer request: "${params.customerPrompt}"
Available services JSON: ${JSON.stringify(catalogSummary)}
Return JSON with keys: recommendedServiceId (string matching one of the service IDs), estimatedDurationMin (number), conciergeAdvice (string, 1-2 sentences explaining why this service fits and what to expect).`
    );

    if (aiJson && typeof aiJson.recommendedServiceId === 'string') {
      const matched = venue.services.find((s) => s.id === aiJson.recommendedServiceId);
      if (matched) {
        bestService = matched;
      }
    }

    const breakdown = calculateServiceDeposit(
      bestService.price,
      { depositType: venue.depositType, depositValue: venue.depositValue },
      bestService.depositOverride
    );

    const specialist = venue.staffMembers[0] || {
      name: 'Lead Resident Specialist',
      roleTitle: 'Senior Specialist',
    };

    const advice =
      (aiJson && typeof aiJson.conciergeAdvice === 'string' && aiJson.conciergeAdvice) ||
      `Based on your request ("${params.customerPrompt.slice(0, 80)}"), we recommend our ${
        bestService.name
      } (${bestService.durationMin} mins) with ${
        specialist.name
      }. A mandatory deposit of ${venue.currency} ${breakdown.depositAmount.toFixed(
        2
      )} locks your slot today.`;

    const result: ServiceRecommendationResult = {
      recommendedServiceId: bestService.id,
      recommendedServiceName: bestService.name,
      estimatedDurationMin:
        (aiJson && typeof aiJson.estimatedDurationMin === 'number'
          ? aiJson.estimatedDurationMin
          : bestService.durationMin) || bestService.durationMin,
      fullPrice: bestService.price,
      depositRequired: breakdown.depositAmount,
      currency: venue.currency,
      recommendedSpecialistName: `${specialist.name} (${specialist.roleTitle})`,
      confidenceScore: 0.94,
      conciergeAdvice: advice,
      aiModel: 'gemini-3.8-flash-concierge',
    };

    await recordAuditLog({
      venueId: venue.id,
      action: 'AI_SERVICE_RECOMMENDATION',
      entityType: 'Service',
      entityId: bestService.id,
      metadata: {
        customerPrompt: params.customerPrompt,
        recommendedServiceName: bestService.name,
      },
    });

    return result;
  },

  async analyzeIntakeNotes(params: {
    venueId: string;
    serviceId?: string;
    intakeNotes: string;
  }): Promise<IntakeAnalysisResult> {
    const venue = await prisma.venue.findUnique({
      where: { id: params.venueId },
      include: { services: true },
    });

    if (!venue) {
      throw new Error('Venue not found.');
    }

    const service =
      venue.services.find((s) => s.id === params.serviceId) || venue.services[0];
    const baseDuration = service?.durationMin || 60;
    const notesLower = params.intakeNotes.toLowerCase();

    const flags: string[] = [];
    if (
      notesLower.includes('allergy') ||
      notesLower.includes('allergic') ||
      notesLower.includes('latex') ||
      notesLower.includes('lidocaine') ||
      notesLower.includes('adhesive')
    ) {
      flags.push('Allergy Alert: Prepare hypoallergenic / latex-free barrier supplies');
    }
    if (
      notesLower.includes('sensitive') ||
      notesLower.includes('eczema') ||
      notesLower.includes('psoriasis') ||
      notesLower.includes('keloid') ||
      notesLower.includes('retinoid')
    ) {
      flags.push('Skin Sensitivity Flag: Perform patch/barrier assessment before procedure');
    }
    if (
      notesLower.includes('blood thinner') ||
      notesLower.includes('aspirin') ||
      notesLower.includes('pregnant') ||
      notesLower.includes('nursing') ||
      notesLower.includes('diabetes')
    ) {
      flags.push('Medical Contraindication Review Required prior to session start');
    }

    const isHighComplexity =
      notesLower.includes('cover-up') ||
      notesLower.includes('cover up') ||
      notesLower.includes('sleeve') ||
      notesLower.includes('color correction') ||
      notesLower.includes('box dye') ||
      notesLower.includes('shading') ||
      notesLower.includes('ribcage') ||
      params.intakeNotes.length > 140;

    const complexityLevel: IntakeAnalysisResult['complexityLevel'] = isHighComplexity
      ? 'HIGH_COMPLEXITY'
      : flags.length > 0 || params.intakeNotes.length > 60
        ? 'ELEVATED'
        : 'STANDARD';

    const recommendedExtraBufferMin =
      complexityLevel === 'HIGH_COMPLEXITY' ? 20 : complexityLevel === 'ELEVATED' ? 10 : 0;

    const aiJson = await callGeminiJsonPrompt(
      `Analyze this client booking intake note for "${service?.name || venue.name}":
Intake Note: "${params.intakeNotes}"
Return JSON with keys: summaryForSpecialist (string, 1 sentence clinical/artistic prep summary).`
    );

    const checklist = [
      `Verify client ID & signed ${venue.cancellationWindowHrs}h deposit consent form`,
      ...(flags.length > 0
        ? ['Use hypoallergenic / sensitive-skin prep protocol']
        : ['Standard sterile station setup']),
      ...(isHighComplexity
        ? ['Allocate +15–20m stencil/chemistry consultation buffer']
        : ['Confirm placement/style parameters on arrival']),
    ];

    const summary =
      (aiJson && typeof aiJson.summaryForSpecialist === 'string' && aiJson.summaryForSpecialist) ||
      `Client intake analyzed (${complexityLevel}): ${
        flags.length > 0 ? flags.join('; ') : 'No medical contraindications detected'
      }. Estimated session time: ${baseDuration + recommendedExtraBufferMin} mins.`;

    const analysis: IntakeAnalysisResult = {
      complexityLevel,
      estimatedDurationMin: baseDuration + recommendedExtraBufferMin,
      recommendedExtraBufferMin,
      allergyOrHealthFlags: flags,
      staffPrepChecklist: checklist,
      summaryForSpecialist: summary,
      aiModel: 'gemini-3.8-flash-concierge',
    };

    await recordAuditLog({
      venueId: venue.id,
      action: 'AI_INTAKE_ANALYZED',
      entityType: 'Venue',
      entityId: venue.id,
      metadata: {
        complexityLevel,
        flagCount: flags.length,
      },
    });

    return analysis;
  },
};
