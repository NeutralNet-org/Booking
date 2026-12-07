import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { GeminiConciergeService } from '../services/geminiService';

export const aiRouter = Router();

const recommendSchema = z.object({
  venueId: z.string().min(1),
  customerPrompt: z.string().min(3).max(1000),
});

const intakeAnalysisSchema = z.object({
  venueId: z.string().min(1),
  serviceId: z.string().optional(),
  intakeNotes: z.string().min(3).max(2000),
});

// POST /api/v1/ai/recommend-service — Gemini AI Style & Service Matcher
aiRouter.post('/recommend-service', async (req: Request, res: Response) => {
  try {
    const parsed = recommendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const recommendation = await GeminiConciergeService.recommendServiceForCustomer(parsed.data);
    res.json({ recommendation });
  } catch (err) {
    console.error('Gemini recommend-service error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to generate AI recommendation.',
    });
  }
});

// POST /api/v1/ai/analyze-intake — Gemini AI Intake & Allergy/Complexity Analyzer
aiRouter.post('/analyze-intake', async (req: Request, res: Response) => {
  try {
    const parsed = intakeAnalysisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const analysis = await GeminiConciergeService.analyzeIntakeNotes(parsed.data);
    res.json({ analysis });
  } catch (err) {
    console.error('Gemini analyze-intake error:', err);
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to analyze intake notes.',
    });
  }
});
