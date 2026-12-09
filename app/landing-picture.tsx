import type { ImgHTMLAttributes } from 'react';

const SOURCES = {
  hero: {
    avif: '/landing/hero-800.avif 800w, /landing/hero-1536.avif 1536w',
    sizes: '(max-width: 700px) 100vw, 1200px',
  },
  activities: {
    avif: '/landing/activities-1086.avif 1086w, /landing/activities-2172.avif 2172w',
    sizes: '(max-width: 700px) 300vw, 1110px',
  },
  gestures: {
    avif: '/landing/gestures-1086.avif 1086w, /landing/gestures-2172.avif 2172w',
    sizes: '(max-width: 700px) 300vw, 1110px',
  },
} as const;

type LandingPictureProps = ImgHTMLAttributes<HTMLImageElement> & {
  photo: keyof typeof SOURCES;
  sizes?: string;
};

/* AVIF variants first (4 to 5 times lighter); the original WebP stays as fallback. */
export function LandingPicture({ photo, sizes, alt, ...img }: LandingPictureProps) {
  const source = SOURCES[photo];
  return (
    <picture>
      <source type="image/avif" srcSet={source.avif} sizes={sizes ?? source.sizes} />
      <img {...img} alt={alt} />
    </picture>
  );
}
