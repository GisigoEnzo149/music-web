import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MapPin, Phone, Disc3 } from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import { updatePageMeta } from '../lib/formatters';

export default function AboutPage() {
  const { siteContent, settings } = useStoreData();

  useEffect(() => {
    updatePageMeta({
      title: 'About A$AP Sky',
      description:
        'Producer profile, music production philosophy, audio engineering craft, and studio environment of A$AP Sky.',
    });
  }, []);

  const about = siteContent?.about_page || {};
  const studioPhotos = siteContent?.studio_showcase?.items || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-20">
      {/* Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400">
            PRODUCER PROFILE // {settings.location || 'KIGALI, RWANDA'}
          </div>
          <h1 className="font-display font-extrabold text-4xl sm:text-6xl lg:text-7xl leading-[0.96] uppercase">
            {about.headline || 'BUILT FROM SOUND. ENGINEERED FOR IMPACT.'}
          </h1>
          <p className="text-base sm:text-lg text-secondary-app leading-relaxed max-w-2xl">
            {about.introduction ||
              'A$AP Sky is an independent music producer, beatmaker, recording engineer, mixing engineer, and mastering engineer focused on building distinctive sonic worlds for forward-thinking artists.'}
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="aspect-[4/5] rounded-3xl overflow-hidden border border-strong-app bg-surface-app shadow-2xl">
            {about.hero_image || siteContent?.about_editorial?.portrait_url ? (
              <img
                src={about.hero_image || siteContent?.about_editorial?.portrait_url}
                alt="A$AP Sky"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-violet-950/30">
                <Disc3 className="w-20 h-20 text-violet-400/50" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Three Pillar Editorial Breakdown */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-subtle-app">
        <div className="p-7 rounded-3xl bg-surface-app border border-subtle-app space-y-3">
          <div className="font-mono-tech text-xs text-violet-400">01 // PRODUCTION</div>
          <h2 className="font-display text-2xl font-bold">Music Production Background</h2>
          <p className="text-sm text-secondary-app leading-relaxed">
            {about.production_background ||
              'Rooted in contemporary hip-hop, atmospheric trap, afro-fusion, and experimental electronic sound design, every instrumental begins with custom synthesis, textured sampling, and hard-hitting drum architecture.'}
          </p>
        </div>

        <div className="p-7 rounded-3xl bg-surface-app border border-subtle-app space-y-3">
          <div className="font-mono-tech text-xs text-violet-400">02 // ENGINEERING</div>
          <h2 className="font-display text-2xl font-bold">Audio Engineering Craft</h2>
          <p className="text-sm text-secondary-app leading-relaxed">
            {about.engineering_experience ||
              'From intimate vocal tracking to detailed multi-stem mixing and loudness-calibrated mastering, every technical decision serves emotional translation across club sound systems, headphones, and streaming platforms.'}
          </p>
        </div>

        <div className="p-7 rounded-3xl bg-surface-app border border-subtle-app space-y-3">
          <div className="font-mono-tech text-xs text-violet-400">03 // DIRECTION</div>
          <h2 className="font-display text-2xl font-bold">Creative Interests</h2>
          <p className="text-sm text-secondary-app leading-relaxed">
            {about.creative_interests ||
              'Exploring spatial audio depth, custom drum/loop kit curation for fellow beatmakers, analog saturation textures, and collaborative artist development.'}
          </p>
        </div>
      </section>

      {/* Studio Photography */}
      {studioPhotos.length > 0 && (
        <section className="space-y-8">
          <div>
            <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-2">
              STUDIO PHOTOGRAPHS
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase">
              THE WORKSPACE
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {studioPhotos.map((photo, idx) => (
              <div
                key={idx}
                className="rounded-2xl overflow-hidden border border-subtle-app bg-surface-app"
              >
                <div className="aspect-[16/11] overflow-hidden">
                  <img
                    src={photo.image_url}
                    alt={photo.title || 'Studio'}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-105 transition duration-500"
                  />
                </div>
                <div className="p-4">
                  <div className="font-bold text-sm">{photo.title}</div>
                  {photo.description && (
                    <p className="text-xs text-secondary-app mt-1">{photo.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Contact & Collaboration */}
      <section className="rounded-3xl bg-secondary-app border border-strong-app p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase">
            CONNECT WITH A$AP SKY
          </h2>
          <p className="text-sm text-secondary-app max-w-xl leading-relaxed">
            For custom production inquiries, exclusive licensing discussions, sound kit questions, or engineering bookings, reach out directly or submit a studio request.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to="/bookings"
              className="px-6 py-3 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2"
            >
              <span>Book a Studio Session</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/beats"
              className="px-6 py-3 rounded-full border border-subtle-app hover:border-violet-500/50 text-xs font-semibold uppercase tracking-wider"
            >
              Explore Beats
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3 text-sm">
          <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app flex items-center gap-3">
            <Mail className="w-4 h-4 text-violet-400 shrink-0" />
            <a
              href={`mailto:${settings.contact_email || 'studio@asapsky.rw'}`}
              className="font-mono-tech text-xs sm:text-sm hover:text-violet-400"
            >
              {settings.contact_email || 'studio@asapsky.rw'}
            </a>
          </div>
          {settings.contact_phone && (
            <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app flex items-center gap-3">
              <Phone className="w-4 h-4 text-violet-400 shrink-0" />
              <span className="font-mono-tech text-xs sm:text-sm">{settings.contact_phone}</span>
            </div>
          )}
          <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app flex items-center gap-3">
            <MapPin className="w-4 h-4 text-violet-400 shrink-0" />
            <span className="text-xs sm:text-sm">{settings.location || 'Kigali, Rwanda'}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
