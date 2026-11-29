'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { WhatsAppIcon } from './card-helpers';
import {
  galleryCopy,
  galleryImages,
  local,
  printProducts,
  studioGallery,
  studioWhatsApp,
  type StudioProduct,
} from './lib/studio-content';

export function PrintCatalogue({ ar }: { ar: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [product, setProduct] = useState<StudioProduct | null>(null);

  useEffect(() => {
    if (product && !dialog.current?.open) dialog.current?.showModal();
  }, [product]);

  return (
    <>
      <div className="studio-print-grid">
        {printProducts.map((item) => (
          <button
            className="studio-product"
            key={item.id}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setProduct(item)}
          >
            <span className="studio-product-image studio-image">
              <img {...item.media} alt="" loading="lazy" decoding="async" />
            </span>
            <span className="studio-product-label">
              {local(item.title, ar)}
              <Plus size={19} aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="studio-product-dialog"
        aria-labelledby="studio-product-title"
        onClose={() => setProduct(null)}
      >
        <button
          className="studio-dialog-close"
          type="button"
          aria-label={local(galleryCopy.close, ar)}
          onClick={() => dialog.current?.close()}
        >
          <X size={22} aria-hidden="true" />
        </button>
        {product && (
          <>
            <img {...product.media} alt="" decoding="async" />
            <div className="studio-dialog-copy">
              <h3 id="studio-product-title">{local(product.title, ar)}</h3>
              <p>{local(product.description, ar)}</p>
              <a
                className="studio-button studio-button-orange"
                href={studioWhatsApp(ar, local(product.title, ar))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppIcon />
                {local(galleryCopy.quote, ar)}
              </a>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

type GalleryCategory = keyof typeof studioGallery;
const categories = Object.keys(studioGallery) as GalleryCategory[];

export function StudioGallery({ ar }: { ar: boolean }) {
  const [category, setCategory] = useState<GalleryCategory>('all');
  const track = useRef<HTMLDivElement>(null);
  const items = galleryImages.filter((item) => category === 'all' || item.category === category);
  const Previous = ar ? ChevronRight : ChevronLeft;
  const Next = ar ? ChevronLeft : ChevronRight;

  function slide(direction: number) {
    const strip = track.current;
    const firstImage = strip?.firstElementChild;
    if (!strip || !firstImage) return;
    const gap = Number.parseFloat(getComputedStyle(strip).columnGap) || 0;
    strip.scrollBy({ left: (firstImage.clientWidth + gap) * direction * (ar ? -1 : 1) });
  }

  return (
    <section
      className="studio-shell studio-section studio-gallery"
      id="realisations"
      aria-labelledby="studio-gallery-title"
      data-reveal
    >
      <div className="studio-section-heading">
        <div>
          <p className="studio-eyebrow">{local(galleryCopy.label, ar)}</p>
          <h2 id="studio-gallery-title">{local(galleryCopy.title, ar)}</h2>
        </div>
        <p>{local(galleryCopy.description, ar)}</p>
      </div>
      <div className="studio-gallery-tools">
        <div className="studio-filters" role="group" aria-label={local(galleryCopy.filter, ar)}>
          {categories.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={category === key}
              onClick={() => {
                if (category === key) return;
                track.current?.scrollTo({ left: 0, behavior: 'instant' });
                setCategory(key);
              }}
            >
              {local(studioGallery[key], ar)}
            </button>
          ))}
        </div>
        {items.length > 1 && (
          <div className="studio-slide-controls">
            <button
              type="button"
              aria-label={local(galleryCopy.previous, ar)}
              onClick={() => slide(-1)}
            >
              <Previous size={20} aria-hidden="true" />
            </button>
            <button type="button" aria-label={local(galleryCopy.next, ar)} onClick={() => slide(1)}>
              <Next size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div className="studio-filmstrip" ref={track}>
        {items.map((item) => (
          <figure key={item.media.src}>
            <div className="studio-image">
              <img {...item.media} alt="" loading="lazy" decoding="async" />
            </div>
            <figcaption>{local(item.title, ar)}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
