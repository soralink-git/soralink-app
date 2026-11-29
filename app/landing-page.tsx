'use client';

/* Local, pre-optimized product photography. */
/* eslint-disable @next/next/no-img-element */
import './landing-visual.css';
import './studio.css';
import { useEffect, useRef } from 'react';
import { ChevronDown, MapPin, Plus } from 'lucide-react';
import { WhatsAppIcon } from './card-helpers';
import { PrintCatalogue, StudioGallery } from './landing-gallery';
import LandingExamples from './landing-examples';
import LandingOffers from './landing-offers';
import { signupPath } from './lib/journey-links';
import {
  local,
  objectServices,
  photoServices,
  studioCopy,
  studioFAQ,
  studioMedia,
  studioWhatsApp,
  studioWorlds,
  type LocalText,
} from './lib/studio-content';

function WhatsAppLink({
  ar,
  subject,
  children,
  className = 'studio-button studio-button-orange',
}: {
  ar: boolean;
  subject: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={studioWhatsApp(ar, subject)}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
    >
      <WhatsAppIcon />
      {children}
    </a>
  );
}

function ServiceLinks({ ar, services }: { ar: boolean; services: LocalText[] }) {
  return (
    <ul className="studio-service-links">
      {services.map((service) => (
        <li key={service[0]}>
          <WhatsAppLink ar={ar} subject={local(service, ar)} className="studio-service-link">
            {local(service, ar)}
          </WhatsAppLink>
        </li>
      ))}
    </ul>
  );
}

export default function LandingPage({ ar, auth }: { ar: boolean; auth: boolean }) {
  const root = useRef<HTMLElement>(null);
  const signup = signupPath(ar, undefined, auth);
  const demo = '/demo' + (ar ? '?lang=ar' : '');
  const project = local(studioCopy.project, ar);
  const statement = local(studioCopy.approachTitle, ar).split(' ');

  useEffect(() => {
    if (!root.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('studio-entered');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.08 },
    );
    root.current.querySelectorAll('[data-reveal]').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <main id="main-content" tabIndex={-1} ref={root} className="studio">
      <section className="studio-hero" aria-labelledby="studio-title">
        <div className="studio-shell studio-hero-layout">
          <div className="studio-hero-copy">
            <p className="studio-eyebrow">
              <span aria-hidden="true" /> {local(studioCopy.locationKicker, ar)}
            </p>
            <h1 id="studio-title">
              <span className="studio-title-line">{local(studioCopy.headlineStart, ar)}</span>{' '}
              <em className="studio-title-line">{local(studioCopy.headlineAccent, ar)}</em>{' '}
              <span className="studio-title-line">{local(studioCopy.headlineEnd, ar)}</span>
            </h1>
            <p className="studio-hero-description">{local(studioCopy.heroDescription, ar)}</p>
            <div className="studio-actions">
              <a className="studio-button studio-button-orange" href="#fonctionnalites">
                {local(studioCopy.discover, ar)}
              </a>
              <WhatsAppLink
                ar={ar}
                subject={project}
                className="studio-button studio-button-outline"
              >
                {local(studioCopy.order, ar)}
              </WhatsAppLink>
            </div>
          </div>
          <picture className="studio-hero-image studio-image">
            <source media="(max-width: 760px)" srcSet="/landing/studio/hero-mobile.webp" />
            <img {...studioMedia.hero} fetchPriority="high" alt={local(studioCopy.heroAlt, ar)} />
          </picture>
        </div>
      </section>

      <section className="studio-approach" id="approche" aria-labelledby="studio-approach-title">
        <div className="studio-shell">
          <div className="studio-hero-bar">
            <a className="studio-hero-scroll" href="#studio-approach-title">
              <ChevronDown size={17} aria-hidden="true" /> {local(studioCopy.explore, ar)}
            </a>
          </div>
          <div className="studio-section studio-approach-copy">
            <p className="studio-eyebrow">{local(studioCopy.approachLabel, ar)}</p>
            <h2 id="studio-approach-title" className="studio-statement">
              {statement.map((word, index) => {
                const start = 8 + (index * 30) / Math.max(1, statement.length - 1);
                return (
                  <span key={index + '-' + word}>
                    <span
                      className="studio-statement-word"
                      style={{ animationRange: `cover ${start}% cover ${start + 13}%` }}
                    >
                      {word}
                    </span>
                    {index < statement.length - 1 ? ' ' : ''}
                  </span>
                );
              })}
            </h2>
            <p className="studio-approach-description">{local(studioCopy.approachBody, ar)}</p>
            <WhatsAppLink
              ar={ar}
              subject={local(studioCopy.creativeService, ar)}
              className="studio-inline-link"
            >
              {local(studioCopy.discussIdea, ar)}
            </WhatsAppLink>
          </div>
        </div>
      </section>

      <section
        className="studio-shell studio-section"
        id="fonctionnalites"
        aria-labelledby="studio-worlds-title"
        data-reveal
      >
        <div className="studio-section-heading">
          <div>
            <p className="studio-eyebrow">{local(studioCopy.worldsLabel, ar)}</p>
            <h2 id="studio-worlds-title">{local(studioCopy.worldsTitle, ar)}</h2>
          </div>
          <p>{local(studioCopy.worldsIntro, ar)}</p>
        </div>
        <div className="studio-world-grid">
          {studioWorlds.map((world) => (
            <article key={world.key} className={'studio-world studio-world-' + world.key}>
              <a href={world.href} className="studio-world-link">
                <div className="studio-world-image studio-image">
                  <img {...world.media} alt="" loading="lazy" decoding="async" />
                </div>
                <div className="studio-world-copy">
                  <h3>{local(world.title, ar)}</h3>
                  <span className="studio-world-more">
                    <Plus size={18} aria-hidden="true" />
                  </span>
                  <p>{local(world.description, ar)}</p>
                </div>
              </a>
            </article>
          ))}
        </div>
      </section>

      <section
        className="studio-digital"
        id="cartes-digitales"
        aria-labelledby="studio-digital-title"
        data-reveal
      >
        <div className="studio-shell studio-digital-layout">
          <div className="studio-digital-image studio-image">
            <img
              {...studioMedia.digital}
              loading="lazy"
              decoding="async"
              alt={local(studioCopy.digitalAlt, ar)}
            />
          </div>
          <div className="studio-digital-copy">
            <p className="studio-eyebrow">{local(studioCopy.digitalLabel, ar)}</p>
            <h2 id="studio-digital-title">{local(studioCopy.digitalTitle, ar)}</h2>
            <p>{local(studioCopy.digitalBody, ar)}</p>
            <div className="studio-actions">
              <a className="studio-button studio-button-orange" href={signup}>
                {local(studioCopy.signup, ar)}
              </a>
              <a className="studio-button studio-button-outline" href="#tarifs">
                {local(studioCopy.seeNfc, ar)}
              </a>
            </div>
            <p className="studio-trial">{local(studioCopy.trial, ar)}</p>
            <a className="studio-demo-link" href={demo}>
              <img
                src={ar ? '/landing/studio/demo-qr-ar.svg' : '/landing/studio/demo-qr.svg'}
                width="52"
                height="52"
                loading="lazy"
                alt=""
              />
              <span>{local(studioCopy.seeDemo, ar)}</span>
            </a>
          </div>
        </div>
      </section>

      <section
        className="studio-shell studio-section studio-print"
        id="impression"
        aria-labelledby="studio-print-title"
        data-reveal
      >
        <div className="studio-section-heading">
          <div>
            <p className="studio-eyebrow">SoraPrint</p>
            <h2 id="studio-print-title">{local(studioCopy.printTitle, ar)}</h2>
          </div>
          <p>{local(studioCopy.printBody, ar)}</p>
        </div>
        <PrintCatalogue ar={ar} />
      </section>

      <section
        className="studio-atelier"
        aria-label={local(studioCopy.atelierLabel, ar)}
        data-reveal
      >
        <div className="studio-shell studio-section studio-atelier-layout">
          <article className="studio-atelier-photo" id="photographie">
            <div className="studio-atelier-image studio-image">
              <img
                {...studioMedia.photography}
                alt={local(studioCopy.photoAlt, ar)}
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="studio-atelier-copy">
              <p className="studio-eyebrow">{local(studioCopy.photoLabel, ar)}</p>
              <h2>{local(studioCopy.photoTitle, ar)}</h2>
              <ServiceLinks ar={ar} services={photoServices} />
            </div>
          </article>
          <article className="studio-atelier-objects" id="personnalisation">
            <div className="studio-atelier-image studio-image">
              <img
                {...studioMedia.objects}
                alt={local(studioCopy.objectsAlt, ar)}
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="studio-atelier-copy">
              <p className="studio-eyebrow">{local(studioCopy.objectsLabel, ar)}</p>
              <h2>{local(studioCopy.objectsTitle, ar)}</h2>
              <ServiceLinks ar={ar} services={objectServices} />
            </div>
          </article>
        </div>
      </section>

      <StudioGallery ar={ar} />

      <section className="studio-offers" id="tarifs" aria-labelledby="studio-offers-title">
        <div className="studio-shell studio-section">
          <div className="studio-section-heading">
            <div>
              <p className="studio-eyebrow">{local(studioCopy.offersLabel, ar)}</p>
              <h2 id="studio-offers-title">{local(studioCopy.offersTitle, ar)}</h2>
            </div>
            <a className="studio-inline-link" href="#exemples">
              {local(studioCopy.moreExamples, ar)}
            </a>
          </div>
          <LandingOffers ar={ar} auth={auth} />
          <LandingExamples ar={ar} />
          <div className="visual-faq-list studio-faq" id="faq">
            <h3>{local(studioCopy.faqLabel, ar)}</h3>
            {studioFAQ.map(([question, answer]) => (
              <details key={question[0]}>
                <summary>{local(question, ar)}</summary>
                <p>{local(answer, ar)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section
        className="studio-contact"
        id="contact"
        aria-labelledby="studio-contact-title"
        data-reveal
      >
        <div className="studio-shell studio-section studio-contact-layout">
          <div>
            <p className="studio-eyebrow">
              <MapPin size={17} aria-hidden="true" /> {local(studioCopy.location, ar)}
            </p>
            <h2 id="studio-contact-title">{local(studioCopy.contactTitle, ar)}</h2>
          </div>
          <div>
            <p>{local(studioCopy.contactBody, ar)}</p>
            <div className="studio-actions">
              <WhatsAppLink ar={ar} subject={project}>
                {local(studioCopy.contactWhatsApp, ar)}
              </WhatsAppLink>
              <a className="studio-inline-link" href="#cartes-digitales">
                {local(studioCopy.contactDigital, ar)}
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
