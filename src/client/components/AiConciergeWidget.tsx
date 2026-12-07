import React, { useState } from 'react';
import { Sparkles, Send, Clock, CheckCircle2, ShieldAlert, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Recommendation {
  recommendedServiceId: string;
  recommendedServiceName: string;
  estimatedDurationMin: number;
  fullPrice: number;
  depositRequired: number;
  currency: string;
  recommendedSpecialistName: string;
  conciergeAdvice: string;
  aiModel: string;
}

interface IntakeAnalysis {
  complexityLevel: 'STANDARD' | 'ELEVATED' | 'HIGH_COMPLEXITY';
  estimatedDurationMin: number;
  recommendedExtraBufferMin: number;
  allergyOrHealthFlags: string[];
  staffPrepChecklist: string[];
  summaryForSpecialist: string;
}

interface Props {
  venueId: string;
  venueName: string;
  onSelectRecommendedService: (serviceId: string) => void;
}

export const AiConciergeWidget: React.FC<Props> = ({
  venueId,
  venueName,
  onSelectRecommendedService,
}) => {
  const [mode, setMode] = useState<'MATCHER' | 'INTAKE'>('MATCHER');
  const [prompt, setPrompt] = useState('');
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [intakeAnalysis, setIntakeAnalysis] = useState<IntakeAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);

    try {
      if (mode === 'MATCHER') {
        const res = await apiFetch<{ recommendation: Recommendation }>('/ai/recommend-service', {
          method: 'POST',
          body: JSON.stringify({
            venueId,
            customerPrompt: prompt,
          }),
        });
        setRecommendation(res.recommendation);
      } else {
        const res = await apiFetch<{ analysis: IntakeAnalysis }>('/ai/analyze-intake', {
          method: 'POST',
          body: JSON.stringify({
            venueId,
            intakeNotes: prompt,
          }),
        });
        setIntakeAnalysis(res.analysis);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Concierge request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-brand-950/50 border border-brand-500/30 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-brand-600/30 border border-brand-500/40 flex items-center justify-center text-brand-300">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">Gemini AI Appointment Concierge</div>
            <div className="text-[10px] text-brand-300">
              Smart Service Matcher & Intake Complexity Assistant
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px]">
        <button
          type="button"
          onClick={() => {
            setMode('MATCHER');
            setError(null);
          }}
          className={`py-1.5 rounded-lg font-semibold transition ${
            mode === 'MATCHER' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Style & Service Matcher
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('INTAKE');
            setError(null);
          }}
          className={`py-1.5 rounded-lg font-semibold transition ${
            mode === 'INTAKE' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Intake & Allergy Check
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            mode === 'MATCHER'
              ? `Describe what you want at ${venueName} (e.g., "I want a shoulder wolf tattoo with blackwork shading")`
              : 'Paste your intake notes, design complexity, or skin/allergy history for instant analysis...'
          }
          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-brand-500"
        />

        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="w-full py-2 px-3 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
        >
          <Send className="w-3.5 h-3.5" />
          {loading
            ? 'Gemini AI Analyzing...'
            : mode === 'MATCHER'
              ? 'Find Ideal Service & Estimate Duration'
              : 'Analyze Intake & Prep Flags'}
        </button>
      </form>

      {error && (
        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {mode === 'MATCHER' && recommendation && (
        <div className="p-3.5 rounded-xl bg-slate-950/90 border border-brand-500/30 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-400">
              AI Recommended Service
            </span>
            <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
              <Clock className="w-3 h-3" /> ~{recommendation.estimatedDurationMin} mins
            </span>
          </div>
          <div className="font-bold text-sm text-white">
            {recommendation.recommendedServiceName}
          </div>
          <p className="text-slate-300 text-[11px] leading-relaxed">
            {recommendation.conciergeAdvice}
          </p>
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div className="text-[11px] text-slate-400">
              Deposit:{' '}
              <strong className="text-emerald-400">
                {recommendation.currency} {recommendation.depositRequired.toFixed(2)}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => onSelectRecommendedService(recommendation.recommendedServiceId)}
              className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold flex items-center gap-1 text-[11px]"
            >
              Book This Service <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {mode === 'INTAKE' && intakeAnalysis && (
        <div className="p-3.5 rounded-xl bg-slate-950/90 border border-amber-500/30 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-300 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Complexity: {intakeAnalysis.complexityLevel}
            </span>
            <span className="text-slate-300">
              Est. {intakeAnalysis.estimatedDurationMin}m (+
              {intakeAnalysis.recommendedExtraBufferMin}m buffer)
            </span>
          </div>
          <p className="text-[11px] text-slate-300">{intakeAnalysis.summaryForSpecialist}</p>
          {intakeAnalysis.allergyOrHealthFlags.length > 0 && (
            <div className="space-y-1 pt-1">
              {intakeAnalysis.allergyOrHealthFlags.map((flag, i) => (
                <div
                  key={i}
                  className="text-[11px] text-rose-300 bg-rose-500/10 px-2 py-1 rounded border border-rose-500/20"
                >
                  ⚠️ {flag}
                </div>
              ))}
            </div>
          )}
          <div className="space-y-1 pt-1">
            {intakeAnalysis.staffPrepChecklist.map((item, i) => (
              <div key={i} className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3 shrink-0" /> {item}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
