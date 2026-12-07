import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, PlayCircle } from 'lucide-react';
import { VenueShowcaseMedia as ShowcaseConfig } from '../../shared/venueThemes';

interface Props {
  config: ShowcaseConfig;
  venueName: string;
}

function parseVideoUrl(rawUrl: string): { type: 'iframe' | 'video'; embedUrl: string } | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (ytMatch) {
    return { type: 'iframe', embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0` };
  }
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return { type: 'iframe', embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }
  return { type: 'video', embedUrl: url };
}

export const VenueShowcaseMedia: React.FC<Props> = ({ config, venueName }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const images = config.images || [];
  const video = config.mode === 'video' ? parseVideoUrl(config.videoUrl || '') : null;

  useEffect(() => {
    if (config.mode !== 'slider' || !config.autoSlide || images.length <= 1 || paused) return;
    const ms = Math.max(2000, (config.intervalSec || 4) * 1000);
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % images.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [config.mode, config.autoSlide, config.intervalSec, images.length, paused]);

  if (!config.enabled) return null;
  if (config.mode === 'video' && !video) return null;
  if (config.mode === 'slider' && images.length === 0) return null;

  return (
    <section
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {(config.title || config.subtitle) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            {config.title && (
              <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                {config.mode === 'video' && <PlayCircle className="w-5 h-5 text-brand-400" />}
                {config.title}
              </h3>
            )}
            {config.subtitle && <p className="text-xs text-slate-400 mt-0.5">{config.subtitle}</p>}
          </div>
        </div>
      )}

      {config.mode === 'video' && video ? (
        <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 max-w-3xl mx-auto aspect-video shadow-xl">
          {video.type === 'iframe' ? (
            <iframe
              src={video.embedUrl}
              title={`${venueName} showcase video`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video src={video.embedUrl} controls playsInline className="w-full h-full object-contain bg-black" />
          )}
        </div>
      ) : (
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-xl">
          <div className="aspect-[16/9] sm:aspect-[21/9] w-full relative overflow-hidden">
            <img
              src={images[activeIdx % images.length]}
              alt={`${venueName} portfolio ${activeIdx + 1}`}
              className="w-full h-full object-cover transition-all duration-500"
            />
          </div>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveIdx((prev) => (prev - 1 + images.length) % images.length)}
                aria-label="Previous slide"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/75 border border-slate-700 text-white hover:bg-slate-900 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIdx((prev) => (prev + 1) % images.length)}
                aria-label="Next slide"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-950/75 border border-slate-700 text-white hover:bg-slate-900 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-slate-950/70 px-2.5 py-1 rounded-full">
                {images.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIdx ? 'w-5 v-accent-bg' : 'w-1.5 bg-slate-500'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
