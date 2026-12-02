import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit3,
  Copy,
  Trash2,
  Eye,
  Play,
  Pause,
  ArrowLeft,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import AdminFileUploadZone from '../../components/admin/AdminFileUploadZone';
import WaveformVisualizer from '../../components/audio/WaveformVisualizer';
import { extractWaveformFromFile } from '../../lib/audioWaveform';
import { formatDateShort, formatDuration, formatRwf } from '../../lib/formatters';

const DEFAULT_BEAT_LICENSES = [
  {
    name: 'Basic MP3 Lease',
    tier_type: 'Basic',
    price_rwf: 25000,
    description: 'Untagged MP3 delivery for independent streaming and mixtapes.',
    usage_permissions: 'Non-exclusive recording rights',
    commercial_permissions: '1 Commercial Music Video',
    streaming_limit: '50,000 Audio Streams',
    distribution_limit: '2,500 Copies',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: 'MP3 (320kbps)',
    full_terms:
      'Non-exclusive Basic Lease granted by A$AP Sky. Licensee may distribute up to 2,500 copies and 50,000 monetized streams. Mandatory producer credit: Prod. by A$AP Sky.',
    is_enabled: true,
  },
  {
    name: 'Premium WAV Lease',
    tier_type: 'Premium',
    price_rwf: 55000,
    description: 'Studio 24-Bit WAV + MP3 master for commercial singles and EPs.',
    usage_permissions: 'Commercial release & live performances',
    commercial_permissions: '2 Monetized Music Videos',
    streaming_limit: '250,000 Audio Streams',
    distribution_limit: '10,000 Copies',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: '24-Bit WAV + MP3',
    full_terms:
      'Non-exclusive Premium WAV Lease granted by A$AP Sky. Includes 24-Bit studio WAV master and MP3. Up to 250,000 streams.',
    is_enabled: true,
  },
  {
    name: 'Unlimited Stems Pro',
    tier_type: 'Unlimited',
    price_rwf: 120000,
    description: 'Unlimited streams, WAV master + tracked-out stems for full mixing control.',
    usage_permissions: 'Unlimited commercial & broadcast usage',
    commercial_permissions: 'Unlimited Music Videos',
    streaming_limit: 'Unlimited Streams',
    distribution_limit: 'Unlimited Copies',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: '24-Bit WAV + Tracked-Out Stems ZIP + MP3',
    full_terms:
      'Non-exclusive Unlimited Lease granted by A$AP Sky with unlimited streams, copies, and full stem delivery.',
    is_enabled: true,
  },
  {
    name: 'Exclusive Ownership Rights',
    tier_type: 'Exclusive',
    price_rwf: 450000,
    description: 'Beat is permanently removed from public licensing after verified purchase.',
    usage_permissions: 'Exclusive commercial exploitation worldwide',
    commercial_permissions: 'Full Commercial Monetization',
    streaming_limit: 'Unlimited',
    distribution_limit: 'Unlimited',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: true,
    delivery_formats: '24-Bit WAV Master + Full Multi-Track Stems ZIP',
    full_terms:
      'Exclusive Rights Agreement. Upon verified payment, A$AP Sky removes this instrumental from future public sale.',
    is_enabled: true,
  },
];

const EMPTY_BEAT = {
  title: '',
  slug: '',
  producer_name: 'A$AP Sky',
  description: '',
  genre: 'Trap',
  subgenre: '',
  bpm: 142,
  musical_key: 'F#m',
  duration_seconds: 150,
  duration_label: '2:30',
  mood: 'Dark & Atmospheric',
  tags_text: 'trap, dark, kigali, 808',
  artwork_url: '',
  preview_audio_url: '',
  waveform_peaks: [],
  audio_source: 'native',
  soundcloud_url: '',
  soundcloud_embed_enabled: false,
  soundcloud_display_mode: 'visual',
  private_master_path: '',
  private_master_filename: '',
  private_master_size: 0,
  private_additional_files: [],
  is_featured: false,
  featured_order: 0,
  is_available: true,
  status: 'draft',
};

export default function AdminBeatsPage() {
  const { adminFetch } = useAdminAuth();
  const { refreshStorefront } = useStoreData();
  const { notify, confirmAction } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [beats, setBeats] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Full-Page Creation / Editing Studio State
  const [editorOpen, setEditorOpen] = useState(searchParams.get('mode') === 'create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_BEAT);
  const [licenses, setLicenses] = useState(DEFAULT_BEAT_LICENSES);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [localAudioPlaying, setLocalAudioPlaying] = useState(false);
  const [localAudioEl, setLocalAudioEl] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [beatsData, tplData] = await Promise.all([
        adminFetch('/api/admin-manage?resource=beats'),
        adminFetch('/api/admin-manage?resource=license_templates'),
      ]);
      setBeats(beatsData || []);
      setTemplates(tplData || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (searchParams.get('mode') === 'create') {
      openCreateStudio();
    }
  }, [searchParams]);

  const openCreateStudio = () => {
    setEditingId(null);
    setForm(EMPTY_BEAT);
    if (templates.length > 0) {
      setLicenses(
        templates
          .filter((t) => t.is_active)
          .map((t) => ({
            name: t.name,
            tier_type: t.tier_type,
            price_rwf: t.default_price_rwf,
            description: t.description,
            usage_permissions: t.usage_permissions,
            commercial_permissions: t.commercial_permissions,
            streaming_limit: t.streaming_limit,
            distribution_limit: t.distribution_limit,
            monetization_allowed: t.monetization_allowed,
            credit_requirement: t.credit_requirement,
            is_exclusive: t.is_exclusive,
            delivery_formats: t.delivery_formats,
            full_terms: t.full_terms,
            is_enabled: true,
          }))
      );
    } else {
      setLicenses(DEFAULT_BEAT_LICENSES);
    }
    setDirty(false);
    setEditorOpen(true);
  };

  const openEditStudio = (beat) => {
    setEditingId(beat.id);
    setForm({
      ...EMPTY_BEAT,
      ...beat,
      tags_text: Array.isArray(beat.tags) ? beat.tags.join(', ') : '',
      private_additional_files: Array.isArray(beat.private_additional_files)
        ? beat.private_additional_files
        : [],
    });
    setLicenses(
      Array.isArray(beat.licenses) && beat.licenses.length > 0
        ? beat.licenses
        : DEFAULT_BEAT_LICENSES
    );
    setDirty(false);
    setEditorOpen(true);
  };

  const closeStudio = async () => {
    if (dirty) {
      const ok = await confirmAction({
        title: 'Discard Unsaved Beat Changes?',
        message: 'You have unsaved changes in the beat studio. Leave without saving?',
        confirmLabel: 'Discard Changes',
        danger: true,
      });
      if (!ok) return;
    }
    if (localAudioEl) {
      localAudioEl.pause();
      setLocalAudioPlaying(false);
    }
    setEditorOpen(false);
    setSearchParams({});
  };

  const updateField = (key, val) => {
    setDirty(true);
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'title' && !editingId) {
        next.slug = String(val)
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
      }
      return next;
    });
  };

  const handleSaveBeat = async (targetStatus) => {
    if (!form.title.trim() || !form.genre.trim() || !form.bpm || !form.musical_key.trim()) {
      notify('Title, Genre, BPM, and Musical Key are required.', 'error');
      return;
    }
    if (
      targetStatus === 'published' &&
      !form.preview_audio_url &&
      !(form.audio_source === 'soundcloud' && form.soundcloud_url)
    ) {
      notify('Upload a public audio preview or configure a SoundCloud URL before publishing.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payloadBeat = {
        ...form,
        status: targetStatus,
        tags: form.tags_text
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editingId) {
        await adminFetch('/api/admin-manage?resource=beats', {
          method: 'PUT',
          body: JSON.stringify({ id: editingId, beat: payloadBeat, licenses }),
        });
        notify(
          targetStatus === 'published'
            ? `"${form.title}" published to Beat Marketplace.`
            : `Changes saved to "${form.title}".`,
          'success'
        );
      } else {
        await adminFetch('/api/admin-manage?resource=beats', {
          method: 'POST',
          body: JSON.stringify({ beat: payloadBeat, licenses }),
        });
        notify(
          targetStatus === 'published'
            ? `"${form.title}" created & published!`
            : `Draft "${form.title}" saved.`,
          'success'
        );
      }

      setDirty(false);
      setEditorOpen(false);
      setSearchParams({});
      await loadData();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (beat, nextStatus) => {
    try {
      await adminFetch('/api/admin-manage?resource=beats', {
        method: 'PUT',
        body: JSON.stringify({ id: beat.id, quick_status: nextStatus }),
      });
      notify(`"${beat.title}" set to ${nextStatus}.`, 'success');
      await loadData();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDuplicate = async (beat) => {
    try {
      await adminFetch('/api/admin-manage?resource=beats', {
        method: 'POST',
        body: JSON.stringify({ action: 'duplicate', beat_id: beat.id }),
      });
      notify(`Duplicated "${beat.title}" as draft.`, 'success');
      await loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (beat) => {
    const ok = await confirmAction({
      title: `Delete "${beat.title}"?`,
      message:
        'If this beat has historical customer orders, it will be safely archived instead to preserve purchase history.',
      confirmLabel: 'Delete / Archive',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await adminFetch('/api/admin-manage?resource=beats', {
        method: 'DELETE',
        body: JSON.stringify({ id: beat.id }),
      });
      notify(res.message || `Removed "${beat.title}".`, 'success');
      await loadData();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const filteredBeats = useMemo(() => {
    return beats.filter((b) => {
      if (genreFilter !== 'all' && b.genre !== genreFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return b.title?.toLowerCase().includes(q) || b.genre?.toLowerCase().includes(q);
      }
      return true;
    });
  }, [beats, genreFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredBeats.length / pageSize));
  const paginated = filteredBeats.slice((page - 1) * pageSize, page * pageSize);
  const genres = Array.from(new Set(beats.map((b) => b.genre).filter(Boolean)));

  // FULL-PAGE BEAT CREATION / EDITING STUDIO
  if (editorOpen) {
    return (
      <div className="space-y-8 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle-app pb-5">
          <div>
            <button
              type="button"
              onClick={closeStudio}
              className="inline-flex items-center gap-1.5 text-xs font-mono-tech uppercase text-muted-app hover:text-primary-app mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Beat Listing</span>
            </button>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              {editingId ? `Edit Beat — ${form.title}` : 'Add New Beat — Production Studio'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              className="px-4 py-2.5 rounded-xl border border-subtle-app text-xs font-semibold inline-flex items-center gap-1.5 hover:border-violet-500/40"
            >
              <Eye className="w-4 h-4" />
              <span>Preview Customer Card</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveBeat('draft')}
              className="px-4 py-2.5 rounded-xl bg-surface-app border border-strong-app text-xs font-semibold"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveBeat('published')}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shadow-lg shadow-violet-600/25"
            >
              {saving ? 'Saving...' : 'Publish Beat'}
            </button>
          </div>
        </div>

        {/* SECTION A & B: ARTWORK + AUDIO UPLOADS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
            <div className="font-mono-tech text-xs text-violet-400 uppercase">Section A // Cover Artwork</div>
            <AdminFileUploadZone
              label="Beat Cover Artwork *"
              helperText="Square 1:1 recommended (JPG, PNG, WebP). Becomes the public catalog cover."
              accept=".jpg,.jpeg,.png,.webp"
              mediaCategory="artwork"
              isPrivate={false}
              currentUrl={form.artwork_url}
              associatedType="beat"
              associatedId={editingId}
              associatedTitle={form.title}
              onUploaded={(media) => updateField('artwork_url', media.public_url)}
              onClear={() => updateField('artwork_url', '')}
            />
          </div>

          <div className="lg:col-span-8 p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-6">
            <div className="font-mono-tech text-xs text-violet-400 uppercase">
              Section B // Public Preview, Waveform & Private Master Vault
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <AdminFileUploadZone
                  label="Public Preview Audio (MP3 / WAV)"
                  helperText="Decodes real PCM waveform automatically upon upload. Never upload your untagged master here if using voice tags."
                  accept=".mp3,.wav,.ogg,.m4a"
                  mediaCategory="beat_preview"
                  isPrivate={false}
                  currentUrl={form.preview_audio_url}
                  associatedType="beat"
                  associatedId={editingId}
                  associatedTitle={form.title}
                  onUploaded={async (media, rawFile) => {
                    updateField('preview_audio_url', media.public_url);
                    try {
                      const decoded = await extractWaveformFromFile(rawFile, 96);
                      updateField('waveform_peaks', decoded.peaks);
                      updateField('duration_seconds', decoded.durationSeconds);
                      updateField('duration_label', formatDuration(decoded.durationSeconds));
                      notify('Generated real 96-bar PCM waveform from uploaded audio!', 'success');
                    } catch (err) {
                      console.warn('Waveform decode warning:', err);
                    }
                  }}
                  onClear={() => {
                    updateField('preview_audio_url', '');
                    updateField('waveform_peaks', []);
                  }}
                />

                {form.preview_audio_url && (
                  <div className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          if (!localAudioEl) {
                            const a = new Audio(form.preview_audio_url);
                            a.onended = () => setLocalAudioPlaying(false);
                            a.play();
                            setLocalAudioEl(a);
                            setLocalAudioPlaying(true);
                          } else if (localAudioPlaying) {
                            localAudioEl.pause();
                            setLocalAudioPlaying(false);
                          } else {
                            localAudioEl.src = form.preview_audio_url;
                            localAudioEl.play();
                            setLocalAudioPlaying(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-violet-600 text-white text-xs font-semibold"
                      >
                        {localAudioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{localAudioPlaying ? 'Pause' : 'Test Preview'}</span>
                      </button>
                      <span className="font-mono-tech text-xs text-muted-app">
                        {form.duration_label} ({form.waveform_peaks?.length || 0} bars)
                      </span>
                    </div>
                    <WaveformVisualizer
                      peaks={form.waveform_peaks}
                      isActive={true}
                      progress={1}
                      height={32}
                      interactive={false}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <AdminFileUploadZone
                  label="Private Downloadable Master Beat (WAV / MP3)"
                  helperText="Stored in encrypted private bucket. Never exposed publicly; delivered only via verified order tokens."
                  accept=".wav,.mp3,.zip,.flac"
                  mediaCategory="beat_master"
                  isPrivate={true}
                  currentFilename={form.private_master_filename}
                  currentSize={form.private_master_size}
                  associatedType="beat"
                  associatedId={editingId}
                  associatedTitle={form.title}
                  onUploaded={(media) => {
                    updateField('private_master_path', media.storage_path);
                    updateField('private_master_filename', media.filename);
                    updateField('private_master_size', media.size_bytes);
                  }}
                  onClear={() => {
                    updateField('private_master_path', '');
                    updateField('private_master_filename', '');
                    updateField('private_master_size', 0);
                  }}
                />

                <AdminFileUploadZone
                  label="Optional Stems / Alternate Mixes (ZIP / WAV)"
                  helperText="Attach tracked-out stems or alternate mixes for Unlimited / Exclusive licenses."
                  accept=".zip,.wav,.mp3"
                  mediaCategory="beat_master"
                  isPrivate={true}
                  associatedType="beat"
                  associatedId={editingId}
                  associatedTitle={form.title}
                  onUploaded={(media) => {
                    const nextExtra = [
                      ...(form.private_additional_files || []),
                      {
                        label: 'Tracked-Out Stems / Alt Mix',
                        path: media.storage_path,
                        filename: media.filename,
                        size: media.size_bytes,
                        license_tiers: ['Unlimited', 'Exclusive'],
                      },
                    ];
                    updateField('private_additional_files', nextExtra);
                  }}
                />

                {Array.isArray(form.private_additional_files) && form.private_additional_files.length > 0 && (
                  <div className="space-y-1.5">
                    {form.private_additional_files.map((ef, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-lg bg-secondary-app border border-subtle-app flex items-center justify-between text-xs"
                      >
                        <span className="truncate font-mono-tech">{ef.filename}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'private_additional_files',
                              form.private_additional_files.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-rose-400 hover:underline ml-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* SoundCloud Integration Options */}
            <div className="pt-4 border-t border-subtle-app grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Primary Player Source</label>
                <select
                  value={form.audio_source}
                  onChange={(e) => updateField('audio_source', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                >
                  <option value="native">Website-Hosted Native Player (Default)</option>
                  <option value="soundcloud">Official SoundCloud Embed (Fallback to Native)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SoundCloud Track URL</label>
                <input
                  type="url"
                  value={form.soundcloud_url}
                  onChange={(e) => {
                    updateField('soundcloud_url', e.target.value);
                    if (e.target.value) updateField('soundcloud_embed_enabled', true);
                  }}
                  placeholder="https://soundcloud.com/..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SoundCloud Display Mode</label>
                <select
                  value={form.soundcloud_display_mode}
                  onChange={(e) => updateField('soundcloud_display_mode', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
                >
                  <option value="visual">Visual Artwork Player</option>
                  <option value="classic">Classic Compact Waveform</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION C: BEAT INFORMATION */}
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5">
          <div className="font-mono-tech text-xs text-violet-400 uppercase">
            Section C // Beat Metadata & Discovery Attributes
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Beat Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g. NIGHTFALL IN KIGALI"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">URL Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => updateField('slug', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Genre *</label>
              <input
                type="text"
                value={form.genre}
                onChange={(e) => updateField('genre', e.target.value)}
                placeholder="Trap / Afro-Trap / Drill / R&B"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subgenre</label>
              <input
                type="text"
                value={form.subgenre}
                onChange={(e) => updateField('subgenre', e.target.value)}
                placeholder="Dark Synth Trap"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">BPM *</label>
              <input
                type="number"
                value={form.bpm}
                onChange={(e) => updateField('bpm', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Musical Key *</label>
              <input
                type="text"
                value={form.musical_key}
                onChange={(e) => updateField('musical_key', e.target.value)}
                placeholder="F#m, Cm, Am..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Duration Label</label>
              <input
                type="text"
                value={form.duration_label}
                onChange={(e) => updateField('duration_label', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Mood</label>
              <input
                type="text"
                value={form.mood}
                onChange={(e) => updateField('mood', e.target.value)}
                placeholder="Hypnotic, Aggressive, Nocturnal"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Tags (comma-separated)</label>
              <input
                type="text"
                value={form.tags_text}
                onChange={(e) => updateField('tags_text', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">Beat Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="Sonic character, instruments used, and artist vibe..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-4 flex flex-wrap items-center gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => updateField('is_featured', e.target.checked)}
                  className="accent-violet-600"
                />
                <span>Feature on Homepage ("Enter the Sound")</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_available}
                  onChange={(e) => updateField('is_available', e.target.checked)}
                  className="accent-violet-600"
                />
                <span>Available for Licensing</span>
              </label>
            </div>
          </div>
        </div>

        {/* SECTION D: PER-BEAT LICENSING */}
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-mono-tech text-xs text-violet-400 uppercase">
                Section D // Per-Beat Licensing Configuration
              </div>
              <p className="text-xs text-muted-app mt-0.5">
                Configure RWF prices, limits, delivery formats, and exclusivity independently for this beat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDirty(true);
                setLicenses([
                  ...licenses,
                  {
                    name: 'Custom License',
                    tier_type: 'Custom',
                    price_rwf: 85000,
                    description: 'Tailored commercial terms.',
                    streaming_limit: '500,000 Streams',
                    distribution_limit: '25,000 Copies',
                    credit_requirement: 'Prod. by A$AP Sky',
                    delivery_formats: 'WAV + MP3',
                    is_exclusive: false,
                    is_enabled: true,
                    full_terms: 'Custom license agreement granted by A$AP Sky.',
                  },
                ]);
              }}
              className="px-3.5 py-2 rounded-xl border border-subtle-app text-xs font-semibold hover:border-violet-500/40 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom License</span>
            </button>
          </div>

          <div className="space-y-4">
            {licenses.map((lic, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-secondary-app border border-subtle-app space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={lic.is_enabled !== false}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], is_enabled: e.target.checked };
                        setLicenses(copy);
                      }}
                      className="accent-violet-600"
                    />
                    <span className="font-bold text-sm">{lic.name}</span>
                    <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-elevated-app text-violet-400">
                      {lic.tier_type}
                    </span>
                  </div>
                  {licenses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDirty(true);
                        setLicenses(licenses.filter((_, i) => i !== idx));
                      }}
                      className="text-xs text-rose-400 hover:underline"
                    >
                      Remove Tier
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">License Name</label>
                    <input
                      type="text"
                      value={lic.name}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], name: e.target.value };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">Tier Type</label>
                    <select
                      value={lic.tier_type}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = {
                          ...copy[idx],
                          tier_type: e.target.value,
                          is_exclusive: e.target.value === 'Exclusive',
                        };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    >
                      <option value="Basic">Basic</option>
                      <option value="Premium">Premium</option>
                      <option value="Unlimited">Unlimited</option>
                      <option value="Exclusive">Exclusive</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">Price (RWF)</label>
                    <input
                      type="number"
                      value={lic.price_rwf}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], price_rwf: Number(e.target.value) };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs font-mono-tech"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">Delivery Formats</label>
                    <input
                      type="text"
                      value={lic.delivery_formats || ''}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], delivery_formats: e.target.value };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">Streaming Limit</label>
                    <input
                      type="text"
                      value={lic.streaming_limit || ''}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], streaming_limit: e.target.value };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-app mb-1">Distribution Limit</label>
                    <input
                      type="text"
                      value={lic.distribution_limit || ''}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], distribution_limit: e.target.value };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-muted-app mb-1">Summary Description</label>
                    <input
                      type="text"
                      value={lic.description || ''}
                      onChange={(e) => {
                        setDirty(true);
                        const copy = [...licenses];
                        copy[idx] = { ...copy[idx], description: e.target.value };
                        setLicenses(copy);
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-surface-app border border-subtle-app text-xs"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Customer Preview Modal before Publishing */}
        {previewModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-surface-app border border-strong-app rounded-3xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-xs text-violet-400 uppercase">
                  Customer Storefront Preview
                </span>
                <button type="button" onClick={() => setPreviewModalOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="aspect-square rounded-2xl overflow-hidden bg-secondary-app border border-subtle-app">
                {form.artwork_url ? (
                  <img src={form.artwork_url} alt={form.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted-app">
                    No Artwork Uploaded Yet
                  </div>
                )}
              </div>
              <div>
                <div className="font-display text-xl font-bold">{form.title || 'Untitled Beat'}</div>
                <div className="font-mono-tech text-xs text-muted-app mt-0.5">
                  {form.genre} • {form.bpm} BPM • {form.musical_key} • {form.duration_label}
                </div>
              </div>
              <WaveformVisualizer
                peaks={form.waveform_peaks}
                progress={0.4}
                isActive={true}
                interactive={false}
                height={36}
              />
              <div className="flex items-center justify-between pt-2 border-t border-subtle-app">
                <span className="text-xs text-muted-app">Starting Price</span>
                <span className="font-mono-tech text-sm font-bold">
                  {formatRwf(
                    Math.min(
                      ...licenses
                        .filter((l) => l.is_enabled !== false)
                        .map((l) => Number(l.price_rwf) || 25000)
                    )
                  )}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // BEAT CATALOG MANAGEMENT LISTING
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Beat Catalog Management</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Create, upload real audio waveforms & private masters, configure multi-tier RWF licenses, and publish.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateStudio}
          className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto shadow-lg shadow-violet-600/20"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Beat</span>
        </button>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search beats by title or genre..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          />
        </div>
        <select
          value={genreFilter}
          onChange={(e) => {
            setGenreFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Responsive Table */}
      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING BEATS...</div>
        ) : paginated.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">
            No beats match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3.5 px-4">Beat</th>
                  <th className="py-3.5 px-4">Metadata</th>
                  <th className="py-3.5 px-4">Starting Price</th>
                  <th className="py-3.5 px-4">Vault</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Added</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {paginated.map((beat) => (
                  <tr key={beat.id} className="hover:bg-elevated-app/50 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {beat.artwork_url ? (
                          <img
                            src={beat.artwork_url}
                            alt={beat.title}
                            className="w-11 h-11 rounded-lg object-cover border border-subtle-app shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-violet-950/40 shrink-0" />
                        )}
                        <div>
                          <div className="font-bold text-sm text-primary-app">{beat.title}</div>
                          <div className="text-[11px] text-muted-app">
                            {(beat.licenses || []).length} license tiers
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech">
                      <div>{beat.genre}</div>
                      <div className="text-muted-app">
                        {beat.bpm} BPM • {beat.musical_key} • {beat.duration_label}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech font-bold">
                      {formatRwf(beat.starting_price_rwf)}
                    </td>
                    <td className="py-3.5 px-4">
                      {beat.private_master_path ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-tech text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Master Ready
                        </span>
                      ) : (
                        <span className="text-muted-app font-mono-tech text-[11px]">No Master</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-mono-tech text-[10px] uppercase ${
                          beat.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : beat.status === 'draft'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-zinc-500/20 text-zinc-300'
                        }`}
                      >
                        {beat.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {formatDateShort(beat.created_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditStudio(beat)}
                          title="Edit beat"
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(beat)}
                          title="Duplicate beat"
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {beat.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(beat, 'published')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(beat, 'draft')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-semibold"
                          >
                            Unpublish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(beat)}
                          title="Delete or Archive"
                          className="p-1.5 rounded-lg border border-subtle-app text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="p-4 border-t border-subtle-app flex items-center justify-between text-xs">
            <span className="text-muted-app font-mono-tech">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-subtle-app disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-subtle-app disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
