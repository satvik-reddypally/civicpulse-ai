'use client';

import { useState } from 'react';
import { Construction, Droplets, Lightbulb, MapPin, Trash2, TriangleAlert, Wind } from 'lucide-react';

function glyph(category: string) {
  const c = category.toLowerCase();
  if (c.includes('road')) return Construction;
  if (c.includes('water') || c.includes('sewage')) return Droplets;
  if (c.includes('garbage') || c.includes('sanit') || c.includes('waste')) return Trash2;
  if (c.includes('light') || c.includes('electric')) return Lightbulb;
  if (c.includes('pollution')) return Wind;
  if (c.includes('safety') || c.includes('hazard')) return TriangleAlert;
  return MapPin;
}

/** Evidence photo with a category icon as the fallback when there is no image or it fails to load. */
export default function Thumb({ src, category, alt, className = '' }: { src?: string; category: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const Icon = glyph(category);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-raised text-muted ${className}`} role="img" aria-label={alt}>
        <Icon className="h-1/3 w-1/3 max-h-10 max-w-10" strokeWidth={1.5} />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}
