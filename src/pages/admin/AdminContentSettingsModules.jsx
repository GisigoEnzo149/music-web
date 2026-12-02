import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Save,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import AdminFileUploadZone from '../../components/admin/AdminFileUploadZone';

const DEFAULT_SECTIONS = [
  { key: 'hero', enabled: true, label: 'Opening Hero Experience' },
  { key: 'featured_beats', enabled: true, label: 'Enter the Sound (Featured Beats)' },
  { key: 'sound_library', enabled: true, label: 'The Sound Library (Kits)' },
  { key: 'about_editorial', enabled: true, label: 'Editorial Producer Introduction' },
  { key: 'engineering_services', enabled: true, label: 'Audio Engineering Services' },
  { key: 'studio_experience', enabled: true, label: 'Studio Experience Showcase' },
  { key: 'featured_music', enabled: true, label: 'Featured Music / Releases' },
  { key: 'closing_cta', enabled: true, label: 'Closing Statement & Footer Transition' },
];

// ============================================================================
// 1. ADMIN SITE CONTENT & HOMEPAGE EXPERIENCE EDITOR
// ============================================================================
export function AdminSiteContentPage() {
  const { adminFetch } = useAdminAuth();
  const { refreshStorefront } = useStoreData();
  const { notify } = useToast();

  const [tab, setTab] = useState('sections');
  const [content, setContent] = useState({});
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin-manage?resource=content');
      setContent(res.content || {});
      setServices(res.services || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const saveSection = async (sectionKey, payload) => {
    setSaving(true);
    try {
      await adminFetch('/api/admin-manage?resource=content', {
        method: 'PUT',
        body: JSON.stringify({ section_key: sectionKey, content: payload }),
      });
      setContent((prev) => ({ ...prev, [sectionKey]: payload }));
      await refreshStorefront();
      notify(`Saved "${sectionKey}" changes to live website.`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveService = async (svc) => {
    setSaving(true);
    try {
      await adminFetch('/api/admin-manage?resource=content', {
        method: 'PUT',
        body: JSON.stringify({ service: svc }),
      });
      await loadContent();
      await refreshStorefront();
      notify(`Updated "${svc.name}" service details.`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING CONTENT...</div>;
  }

  const sectionsList = Array.isArray(content.homepage_sections) && content.homepage_sections.length > 0
    ? content.homepage_sections
    : DEFAULT_SECTIONS;

  const hero = content.hero || {
    eyebrow: 'A$AP SKY // PRODUCER • BEATMAKER • AUDIO ENGINEER',
    headline: 'SOUND IS MY LANGUAGE.',
    description:
      'Beats, sound design and professional audio engineering. Built for artists who want their sound to stand out.',
    primary_cta_text: 'EXPLORE BEATS',
    primary_cta_link: '/beats',
    secondary_cta_text: 'WORK WITH ME',
    secondary_cta_link: '/bookings',
    background_image: '',
  };

  const studioShowcase = content.studio_showcase || {
    heading: 'THE STUDIO ENVIRONMENT',
    subheading: 'Treated acoustics, vocal capture chains, tactile synthesis, and calibrated monitoring.',
    items: [],
  };

  const featuredReleases = content.featured_releases || {
    heading: 'FEATURED PRODUCTIONS',
    items: [],
  };

  const aboutPage = content.about_page || {
    headline: 'BUILT FROM SOUND. ENGINEERED FOR IMPACT.',
    introduction: '',
    production_background: '',
    engineering_experience: '',
    creative_interests: '',
    hero_image: '',
  };

  const policies = content.policies || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Site Content & Homepage Architecture</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Reorder or toggle homepage sections, update hero statements, edit studio services, upload studio photography, and manage policy copy.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-subtle-app pb-3">
        {[
          { id: 'sections', label: 'Section Order' },
          { id: 'hero', label: 'Hero & Headlines' },
          { id: 'services', label: 'Engineering Services' },
          { id: 'studio', label: 'Studio Showcase' },
          { id: 'releases', label: 'Featured Music' },
          { id: 'about', label: 'About Profile' },
          { id: 'policies', label: 'Policies & FAQ' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-violet-600 text-white'
                : 'bg-surface-app border border-subtle-app text-secondary-app hover:text-primary-app'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SECTION ORDER & VISIBILITY */}
      {tab === 'sections' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="text-sm font-bold">Homepage Section Sequence & Visibility</div>
          <div className="space-y-2">
            {sectionsList.map((sec, idx) => (
              <div
                key={sec.key}
                className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app flex items-center justify-between gap-3"
              >
                <label className="flex items-center gap-3 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sec.enabled !== false}
                    onChange={(e) => {
                      const next = [...sectionsList];
                      next[idx] = { ...next[idx], enabled: e.target.checked };
                      setContent({ ...content, homepage_sections: next });
                    }}
                    className="accent-violet-600"
                  />
                  <span>{sec.label}</span>
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const next = [...sectionsList];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setContent({ ...content, homepage_sections: next });
                    }}
                    className="p-1.5 rounded-lg border border-subtle-app disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sectionsList.length - 1}
                    onClick={() => {
                      const next = [...sectionsList];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setContent({ ...content, homepage_sections: next });
                    }}
                    className="p-1.5 rounded-lg border border-subtle-app disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('homepage_sections', sectionsList)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Section Layout</span>
          </button>
        </div>
      )}

      {/* TAB 2: HERO */}
      {tab === 'hero' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Eyebrow Label</label>
              <input
                type="text"
                value={hero.eyebrow || ''}
                onChange={(e) => setContent({ ...content, hero: { ...hero, eyebrow: e.target.value } })}
                className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Main Hero Headline</label>
              <input
                type="text"
                value={hero.headline || ''}
                onChange={(e) => setContent({ ...content, hero: { ...hero, headline: e.target.value } })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Supporting Description</label>
              <textarea
                rows={3}
                value={hero.description || ''}
                onChange={(e) =>
                  setContent({ ...content, hero: { ...hero, description: e.target.value } })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Primary CTA Text</label>
              <input
                type="text"
                value={hero.primary_cta_text || ''}
                onChange={(e) =>
                  setContent({ ...content, hero: { ...hero, primary_cta_text: e.target.value } })
                }
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Primary CTA Destination</label>
              <input
                type="text"
                value={hero.primary_cta_link || ''}
                onChange={(e) =>
                  setContent({ ...content, hero: { ...hero, primary_cta_link: e.target.value } })
                }
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
              />
            </div>
            <div className="sm:col-span-2">
              <AdminFileUploadZone
                label="Optional Hero Atmospheric Background Image"
                accept=".jpg,.jpeg,.png,.webp"
                mediaCategory="site_image"
                currentUrl={hero.background_image}
                onUploaded={(m) =>
                  setContent({ ...content, hero: { ...hero, background_image: m.public_url } })
                }
                onClear={() =>
                  setContent({ ...content, hero: { ...hero, background_image: '' } })
                }
              />
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('hero', hero)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Hero Experience</span>
          </button>
        </div>
      )}

      {/* TAB 3: ENGINEERING SERVICES */}
      {tab === 'services' && (
        <div className="space-y-4">
          {services.map((svc, idx) => (
            <div
              key={svc.id}
              className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Service Title</label>
                  <input
                    type="text"
                    value={svc.name}
                    onChange={(e) => {
                      const copy = [...services];
                      copy[idx] = { ...copy[idx], name: e.target.value };
                      setServices(copy);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Starting Price (RWF)</label>
                  <input
                    type="number"
                    value={svc.starting_price_rwf}
                    onChange={(e) => {
                      const copy = [...services];
                      copy[idx] = { ...copy[idx], starting_price_rwf: Number(e.target.value) };
                      setServices(copy);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Turnaround Label</label>
                  <input
                    type="text"
                    value={svc.turnaround || ''}
                    onChange={(e) => {
                      const copy = [...services];
                      copy[idx] = { ...copy[idx], turnaround: e.target.value };
                      setServices(copy);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={svc.description || ''}
                    onChange={(e) => {
                      const copy = [...services];
                      copy[idx] = { ...copy[idx], description: e.target.value };
                      setServices(copy);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveService(svc)}
                className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
              >
                Save {svc.name}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: STUDIO GALLERY */}
      {tab === 'studio' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5">
          <AdminFileUploadZone
            label="Add Studio Photograph to Gallery"
            accept=".jpg,.jpeg,.png,.webp"
            mediaCategory="studio_photo"
            onUploaded={(media) => {
              const nextItems = [
                ...(studioShowcase.items || []),
                {
                  image_url: media.public_url,
                  title: 'A$AP Sky Studio Session',
                  tag: 'STUDIO ENVIRONMENT',
                  description: 'Control room acoustics & hardware.',
                },
              ];
              setContent({
                ...content,
                studio_showcase: { ...studioShowcase, items: nextItems },
              });
            }}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(studioShowcase.items || []).map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-secondary-app border border-subtle-app space-y-3"
              >
                <img
                  src={item.image_url}
                  alt={item.title}
                  className="w-full h-40 object-cover rounded-xl"
                />
                <input
                  type="text"
                  value={item.title || ''}
                  onChange={(e) => {
                    const copy = [...studioShowcase.items];
                    copy[idx] = { ...copy[idx], title: e.target.value };
                    setContent({
                      ...content,
                      studio_showcase: { ...studioShowcase, items: copy },
                    });
                  }}
                  placeholder="Photo title"
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-app border border-subtle-app text-xs font-bold"
                />
                <input
                  type="text"
                  value={item.description || ''}
                  onChange={(e) => {
                    const copy = [...studioShowcase.items];
                    copy[idx] = { ...copy[idx], description: e.target.value };
                    setContent({
                      ...content,
                      studio_showcase: { ...studioShowcase, items: copy },
                    });
                  }}
                  placeholder="Caption / gear description"
                  className="w-full px-3 py-1.5 rounded-lg bg-surface-app border border-subtle-app text-xs"
                />
                <div className="flex justify-between">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...studioShowcase.items];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setContent({
                          ...content,
                          studio_showcase: { ...studioShowcase, items: copy },
                        });
                      }}
                      className="p-1 rounded border border-subtle-app disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === studioShowcase.items.length - 1}
                      onClick={() => {
                        const copy = [...studioShowcase.items];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        setContent({
                          ...content,
                          studio_showcase: { ...studioShowcase, items: copy },
                        });
                      }}
                      className="p-1 rounded border border-subtle-app disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const copy = studioShowcase.items.filter((_, i) => i !== idx);
                      setContent({
                        ...content,
                        studio_showcase: { ...studioShowcase, items: copy },
                      });
                    }}
                    className="text-xs text-rose-400 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('studio_showcase', studioShowcase)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Save Studio Gallery
          </button>
        </div>
      )}

      {/* TAB 5: FEATURED RELEASES */}
      {tab === 'releases' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold">Selected Releases & SoundCloud Highlights</div>
            <button
              type="button"
              onClick={() => {
                const next = [
                  ...(featuredReleases.items || []),
                  { title: '', artist: 'A$AP Sky', description: '', streaming_url: '', soundcloud_url: '' },
                ];
                setContent({
                  ...content,
                  featured_releases: { ...featuredReleases, items: next },
                });
              }}
              className="px-3.5 py-1.5 rounded-xl border border-subtle-app text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Release
            </button>
          </div>

          {(featuredReleases.items || []).map((rel, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-secondary-app border border-subtle-app grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Release Title"
                value={rel.title || ''}
                onChange={(e) => {
                  const copy = [...featuredReleases.items];
                  copy[idx] = { ...copy[idx], title: e.target.value };
                  setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                }}
                className="px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
              />
              <input
                type="text"
                placeholder="Artist / Producer"
                value={rel.artist || ''}
                onChange={(e) => {
                  const copy = [...featuredReleases.items];
                  copy[idx] = { ...copy[idx], artist: e.target.value };
                  setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                }}
                className="px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
              />
              <input
                type="url"
                placeholder="Streaming Link (Spotify / Apple Music)"
                value={rel.streaming_url || ''}
                onChange={(e) => {
                  const copy = [...featuredReleases.items];
                  copy[idx] = { ...copy[idx], streaming_url: e.target.value };
                  setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                }}
                className="px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
              />
              <input
                type="url"
                placeholder="Optional SoundCloud Track URL"
                value={rel.soundcloud_url || ''}
                onChange={(e) => {
                  const copy = [...featuredReleases.items];
                  copy[idx] = { ...copy[idx], soundcloud_url: e.target.value };
                  setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                }}
                className="px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
              />
              <div className="sm:col-span-2 flex justify-between items-center">
                <input
                  type="text"
                  placeholder="Short release note"
                  value={rel.description || ''}
                  onChange={(e) => {
                    const copy = [...featuredReleases.items];
                    copy[idx] = { ...copy[idx], description: e.target.value };
                    setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                  }}
                  className="flex-1 px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs mr-3"
                />
                <button
                  type="button"
                  onClick={() => {
                    const copy = featuredReleases.items.filter((_, i) => i !== idx);
                    setContent({ ...content, featured_releases: { ...featuredReleases, items: copy } });
                  }}
                  className="text-xs text-rose-400"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('featured_releases', featuredReleases)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Save Featured Releases
          </button>
        </div>
      )}

      {/* TAB 6: ABOUT PAGE */}
      {tab === 'about' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">About Page Headline</label>
            <input
              type="text"
              value={aboutPage.headline || ''}
              onChange={(e) =>
                setContent({ ...content, about_page: { ...aboutPage, headline: e.target.value } })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Producer Introduction</label>
            <textarea
              rows={3}
              value={aboutPage.introduction || ''}
              onChange={(e) =>
                setContent({ ...content, about_page: { ...aboutPage, introduction: e.target.value } })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Music Production Background</label>
            <textarea
              rows={3}
              value={aboutPage.production_background || ''}
              onChange={(e) =>
                setContent({
                  ...content,
                  about_page: { ...aboutPage, production_background: e.target.value },
                })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Audio Engineering Experience</label>
            <textarea
              rows={3}
              value={aboutPage.engineering_experience || ''}
              onChange={(e) =>
                setContent({
                  ...content,
                  about_page: { ...aboutPage, engineering_experience: e.target.value },
                })
              }
              className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <AdminFileUploadZone
            label="Producer Portrait Image"
            accept=".jpg,.jpeg,.png,.webp"
            mediaCategory="site_image"
            currentUrl={aboutPage.hero_image}
            onUploaded={(m) =>
              setContent({ ...content, about_page: { ...aboutPage, hero_image: m.public_url } })
            }
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('about_page', aboutPage)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Save About Profile
          </button>
        </div>
      )}

      {/* TAB 7: POLICIES & FAQ */}
      {tab === 'policies' && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5">
          {['licensing', 'faq', 'privacy', 'terms', 'refunds'].map((key) => {
            const p = policies[key] || { title: key.toUpperCase(), body: '' };
            return (
              <div key={key} className="space-y-2 border-b border-subtle-app pb-4">
                <label className="block text-xs font-bold uppercase text-violet-400">{key}</label>
                <input
                  type="text"
                  value={p.title || ''}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      policies: { ...policies, [key]: { ...p, title: e.target.value } },
                    })
                  }
                  placeholder="Page Title"
                  className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-semibold"
                />
                <textarea
                  rows={4}
                  value={p.body || ''}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      policies: { ...policies, [key]: { ...p, body: e.target.value } },
                    })
                  }
                  placeholder="Leave blank to use standard legal placeholder text, or customize here..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                />
              </div>
            );
          })}
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSection('policies', policies)}
            className="px-5 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
          >
            Save All Policy Pages
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. ADMIN SITE SETTINGS & SECURITY MODULE
// ============================================================================
export function AdminSiteSettingsPage() {
  const { adminFetch, changePassword } = useAdminAuth();
  const { refreshStorefront } = useStoreData();
  const { notify } = useToast();

  const [settings, setSettings] = useState({
    brand_name: 'A$AP Sky',
    tagline: 'Independent Music Producer & Audio Engineer',
    currency: 'RWF',
    timezone: 'Africa/Kigali',
    contact_email: 'studio@asapsky.rw',
    contact_phone: '+250 788 000 000',
    location: 'Kigali, Rwanda',
    download_expiry_hours: 72,
    max_download_attempts: 5,
    booking_notice: 'All sessions require administrative confirmation.',
    socials: {
      instagram: 'https://instagram.com',
      youtube: 'https://youtube.com',
      soundcloud: 'https://soundcloud.com',
    },
    promotional_banner: { enabled: false, text: '' },
  });
  const [integrations, setIntegrations] = useState(null);
  const [saving, setSaving] = useState(false);

  // Password update section
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdUpdating, setPwdUpdating] = useState(false);

  useEffect(() => {
    adminFetch('/api/admin-manage?resource=settings')
      .then((res) => {
        if (res.settings && Object.keys(res.settings).length > 0) {
          setSettings((prev) => ({ ...prev, ...res.settings }));
        }
        setIntegrations(res.integrations || null);
      })
      .catch((err) => notify(err.message, 'error'));
  }, [adminFetch, notify]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin-manage?resource=settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
      setSettings(res.settings);
      await refreshStorefront();
      notify('Global platform settings saved.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdUpdating(true);
    try {
      await changePassword({ currentPassword: currPwd, newPassword: newPwd });
      setCurrPwd('');
      setNewPwd('');
      notify('Administrator password updated securely.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setPwdUpdating(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h2 className="font-display text-2xl font-bold">Platform Settings & Security</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Configure RWF currency, Rwanda timezone, download security limits, contact channels, and administrator credentials.
        </p>
      </div>

      {/* Live External Integration Readiness Status (No Secrets Exposed) */}
      {integrations && (
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="w-4 h-4 text-violet-400" />
            <span>Payment & Email Integration Configuration Status</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-secondary-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] uppercase text-muted-app">
                Rwanda Payment Gateway
              </div>
              <div className="font-bold mt-1">{integrations.active_payment_provider}</div>
              <div className="text-muted-app mt-1">
                Methods: {(integrations.supported_methods || []).join(', ')}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-secondary-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] uppercase text-muted-app">
                Transactional Email Delivery
              </div>
              <div className="font-bold mt-1">{integrations.active_email_provider}</div>
              <div className="text-muted-app mt-1">
                Secrets remain strictly server-side and are never returned to the browser.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Store Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5"
      >
        <div className="font-bold text-sm">Brand, Storefront & Download Security</div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Brand Name</label>
            <input
              type="text"
              value={settings.brand_name || ''}
              onChange={(e) => setSettings({ ...settings, brand_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Store Currency</label>
            <input
              type="text"
              value={settings.currency || 'RWF'}
              onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Timezone</label>
            <input
              type="text"
              value={settings.timezone || 'Africa/Kigali'}
              onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Contact Email</label>
            <input
              type="email"
              value={settings.contact_email || ''}
              onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contact Phone</label>
            <input
              type="text"
              value={settings.contact_phone || ''}
              onChange={(e) => setSettings({ ...settings, contact_phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Studio Location</label>
            <input
              type="text"
              value={settings.location || ''}
              onChange={(e) => setSettings({ ...settings, location: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Download Link Expiry (Hours)</label>
            <input
              type="number"
              min="1"
              max="720"
              value={settings.download_expiry_hours || 72}
              onChange={(e) =>
                setSettings({ ...settings, download_expiry_hours: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Max Download Attempts per File</label>
            <input
              type="number"
              min="1"
              max="50"
              value={settings.max_download_attempts || 5}
              onChange={(e) =>
                setSettings({ ...settings, max_download_attempts: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Instagram URL</label>
            <input
              type="url"
              value={settings.socials?.instagram || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  socials: { ...(settings.socials || {}), instagram: e.target.value },
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>

          <div className="sm:col-span-3 pt-2 border-t border-subtle-app flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={Boolean(settings.promotional_banner?.enabled)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    promotional_banner: {
                      ...(settings.promotional_banner || {}),
                      enabled: e.target.checked,
                    },
                  })
                }
                className="accent-violet-600"
              />
              <span>Enable Top Storefront Banner</span>
            </label>
            <input
              type="text"
              value={settings.promotional_banner?.text || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  promotional_banner: {
                    ...(settings.promotional_banner || {}),
                    text: e.target.value,
                  },
                })
              }
              placeholder="e.g. NEW DRUM VAULT OUT NOW — INSTANT RWF DELIVERY"
              className="flex-1 px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-2"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Platform Settings'}</span>
        </button>
      </form>

      {/* Change Administrator Password */}
      <form
        onSubmit={handlePasswordChange}
        className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4 max-w-xl"
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          <KeyRound className="w-4 h-4 text-violet-400" />
          <span>Change Administrator Password</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <input
              type="password"
              value={currPwd}
              onChange={(e) => setCurrPwd(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Password</label>
            <input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={pwdUpdating}
          className="px-4 py-2 rounded-xl bg-secondary-app border border-strong-app hover:border-violet-500/40 text-xs font-semibold"
        >
          {pwdUpdating ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
