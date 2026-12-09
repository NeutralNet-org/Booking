import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Monitor, Smartphone, ExternalLink } from 'lucide-react';

export const VenuePreviewPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/venues"
            className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Venue Registry
          </Link>
          <span className="text-xs font-mono text-emerald-400">/v/{slug}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                viewport === 'desktop' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`px-3 py-1 rounded-md font-semibold inline-flex items-center gap-1.5 ${
                viewport === 'mobile' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile
            </button>
          </div>

          <Link
            to={`/v/${slug}`}
            target="_blank"
            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
          >
            Open Live Tab
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="flex justify-center bg-slate-900/50 border border-slate-800 rounded-2xl p-4 overflow-hidden">
        <iframe
          title={`Preview ${slug}`}
          src={`/v/${slug}`}
          className={`bg-slate-950 rounded-xl border border-slate-800 transition-all duration-300 ${
            viewport === 'mobile' ? 'w-[390px] h-[780px]' : 'w-full h-[780px]'
          }`}
        />
      </div>
    </div>
  );
};
