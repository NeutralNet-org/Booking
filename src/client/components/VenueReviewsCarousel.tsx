import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Star, ChevronLeft, ChevronRight, BadgeCheck } from 'lucide-react';
import { VenueSeededReview } from '../../shared/venueThemes';

interface Props {
  reviews: VenueSeededReview[];
}

export const VenueReviewsCarousel: React.FC<Props> = ({ reviews }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  const scrollByCard = useCallback((dir: 'next' | 'prev') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.7));
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (dir === 'next') {
      if (el.scrollLeft >= maxScroll - 8) el.scrollTo({ left: 0, behavior: 'smooth' });
      else el.scrollBy({ left: step, behavior: 'smooth' });
    } else {
      if (el.scrollLeft <= 8) el.scrollTo({ left: maxScroll, behavior: 'smooth' });
      else el.scrollBy({ left: -step, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    if (!reviews || reviews.length <= 1 || paused) return;
    const id = window.setInterval(() => scrollByCard('next'), 4200);
    return () => window.clearInterval(id);
  }, [reviews?.length, paused, scrollByCard]);

  if (!reviews || reviews.length === 0) return null;

  return (
    <section
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center text-amber-400">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star key={s} className="w-3.5 h-3.5 fill-amber-400" />
            ))}
          </div>
          <h3 className="font-bold text-sm sm:text-base text-white">
            What some of our clients say
          </h3>
        </div>

        {reviews.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByCard('prev')}
              aria-label="Previous reviews"
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByCard('next')}
              aria-label="Next reviews"
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Horizontal Flex Row (no stacked vertical grid on any viewport) */}
      <div
        ref={trackRef}
        className="flex flex-nowrap items-stretch gap-3 overflow-x-auto pb-1.5 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {reviews.map((rev) => {
          const initials = (rev.authorName || 'VC')
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();

          return (
            <div
              key={rev.id}
              className="shrink-0 w-[265px] sm:w-[315px] md:w-[340px] snap-start flex items-start gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800"
            >
              {rev.avatarUrl && !brokenAvatars[rev.id] ? (
                <img
                  src={rev.avatarUrl}
                  alt={rev.authorName}
                  loading="lazy"
                  onError={() => setBrokenAvatars((prev) => ({ ...prev, [rev.id]: true }))}
                  className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0 mt-0.5"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-brand-600/20 border border-brand-500/30 text-brand-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {initials}
                </div>
              )}

              <div className="flex-1 min-w-0 flex flex-col justify-between space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-white truncate">{rev.authorName}</span>
                    <BadgeCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    {rev.location && (
                      <span className="text-[10px] text-slate-400 truncate">• {rev.location}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400 shrink-0">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3 h-3 ${star <= rev.rating ? 'fill-amber-400' : 'text-slate-700'}`}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-[11px] sm:text-xs text-slate-300 leading-snug line-clamp-2">
                  “{rev.comment}”
                </p>

                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                  {rev.serviceName && (
                    <span className="truncate v-accent-text font-medium">{rev.serviceName}</span>
                  )}
                  {rev.dateLabel && <span className="shrink-0 font-mono">{rev.dateLabel}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
