import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit3,
  Copy,
  Trash2,
  ArrowLeft,
  Eye,
  X,
  Lock,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import AdminFileUploadZone from '../../components/admin/AdminFileUploadZone';
import WaveformVisualizer from '../../components/audio/WaveformVisualizer';
import { extractWaveformFromFile } from '../../lib/audioWaveform';
import { formatBytes, formatDateShort, formatRwf } from '../../lib/formatters';

const EMPTY_KIT = {
  title: '',
  slug: '',
  creator: 'A$AP Sky',
  category_name: 'Drum Kits',
  subcategory: '',
  short_description: '',
  description: '',
  price_rwf: 35000,
  artwork_url: '',
  demo_audio_url: '',
  demo_waveform_peaks: [],
  demo_duration_seconds: 0,
  private_files: [],
  contents_text: '25 Punchy 808s & Sub Basses\n30 Crisp Snare & Clap Transients\n40 Hi-Hat & Perc Loops\n15 Custom MIDI Progressions',
  sample_count: 110,
  file_formats: '24-Bit WAV, MIDI',
  compatibility: 'FL Studio, Ableton Live, Logic Pro, Pro Tools, All DAWs',
  file_size_label: '340 MB Unzipped',
  version: '1.0',
  tags_text: 'drums, trap, 808, kigali',
  is_featured: true,
  featured_order: 0,
  is_available: true,
  status: 'draft',
};

export default function AdminKitsPage() {
  const { adminFetch } = useAdminAuth();
  const { refreshStorefront } = useStoreData();
  const { notify, confirmAction } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [kits, setKits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [editorOpen, setEditorOpen] = useState(searchParams.get('mode') === 'create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_KIT);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kitsData, catsData] = await Promise.all([
        adminFetch('/api/admin-manage?resource=kits'),
        adminFetch('/api/admin-manage?resource=categories'),
      ]);
      setKits(kitsData || []);
      setCategories((catsData || []).filter((c) => c.type === 'kit'));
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
      setEditingId(null);
      setForm(EMPTY_KIT);
      setDirty(false);
      setEditorOpen(true);
    }
  }, [searchParams]);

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

  const openEdit = (kit) => {
    setEditingId(kit.id);
    setForm({
      ...EMPTY_KIT,
      ...kit,
      contents_text: Array.isArray(kit.contents_list) ? kit.contents_list.join('\n') : '',
      tags_text: Array.isArray(kit.tags) ? kit.tags.join(', ') : '',
      private_files: Array.isArray(kit.private_files) ? kit.private_files : [],
    });
    setDirty(false);
    setEditorOpen(true);
  };

  const handleCloseEditor = async () => {
    if (dirty) {
      const ok = await confirmAction({
        title: 'Discard Unsaved Kit Changes?',
        message: 'Leave the sound kit studio without saving?',
        confirmLabel: 'Discard',
        danger: true,
      });
      if (!ok) return;
    }
    setEditorOpen(false);
    setSearchParams({});
  };

  const handleSave = async (targetStatus) => {
    if (!form.title.trim() || !form.category_name.trim() || Number(form.price_rwf) < 0) {
      notify('Product name, category, and valid RWF price are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        status: targetStatus,
        contents_list: form.contents_text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        tags: form.tags_text
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };

      if (editingId) {
        await adminFetch('/api/admin-manage?resource=kits', {
          method: 'PUT',
          body: JSON.stringify({ id: editingId, kit: payload }),
        });
        notify(`Updated sound kit "${form.title}".`, 'success');
      } else {
        await adminFetch('/api/admin-manage?resource=kits', {
          method: 'POST',
          body: JSON.stringify({ kit: payload }),
        });
        notify(`Created sound kit "${form.title}".`, 'success');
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

  const handleQuickStatus = async (kit, status) => {
    try {
      await adminFetch('/api/admin-manage?resource=kits', {
        method: 'PUT',
        body: JSON.stringify({ id: kit.id, quick_status: status }),
      });
      notify(`"${kit.title}" set to ${status}.`, 'success');
      await loadData();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDuplicate = async (kit) => {
    try {
      await adminFetch('/api/admin-manage?resource=kits', {
        method: 'POST',
        body: JSON.stringify({ action: 'duplicate', kit_id: kit.id }),
      });
      notify(`Duplicated "${kit.title}".`, 'success');
      await loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (kit) => {
    const ok = await confirmAction({
      title: `Delete "${kit.title}"?`,
      message: 'Products with historical orders are safely archived instead of hard-deleted.',
      confirmLabel: 'Delete / Archive',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await adminFetch('/api/admin-manage?resource=kits', {
        method: 'DELETE',
        body: JSON.stringify({ id: kit.id }),
      });
      notify(res.message || `Deleted "${kit.title}".`, 'success');
      await loadData();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const categoryOptions = useMemo(() => {
    const base = [
      'Drum Kits',
      'Loop Kits',
      'MIDI Packs',
      'Presets',
      'Sample Packs',
      'Vocal Packs',
      'Other Digital Products',
    ];
    return Array.from(new Set([...base, ...categories.map((c) => c.name)]));
  }, [categories]);

  const filteredKits = useMemo(() => {
    return kits.filter((k) => {
      if (catFilter !== 'all' && k.category_name !== catFilter) return false;
      if (statusFilter !== 'all' && k.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return k.title?.toLowerCase().includes(q) || k.category_name?.toLowerCase().includes(q);
      }
      return true;
    });
  }, [kits, catFilter, statusFilter, search]);

  if (editorOpen) {
    return (
      <div className="space-y-8 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle-app pb-5">
          <div>
            <button
              type="button"
              onClick={handleCloseEditor}
              className="inline-flex items-center gap-1.5 text-xs font-mono-tech uppercase text-muted-app hover:text-primary-app mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sound Kits</span>
            </button>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              {editingId ? `Edit Kit — ${form.title}` : 'Add New Sound Kit'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="px-4 py-2.5 rounded-xl border border-subtle-app text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4" />
              <span>Preview Product</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="px-4 py-2.5 rounded-xl bg-surface-app border border-strong-app text-xs font-semibold"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('published')}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shadow-lg shadow-violet-600/25"
            >
              {saving ? 'Saving...' : 'Publish Product'}
            </button>
          </div>
        </div>

        {/* SECTION A, B, C: ARTWORK, PRIVATE DIGITAL FILES, PUBLIC AUDIO DEMO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
            <div className="font-mono-tech text-xs text-violet-400 uppercase">Section A // Cover Artwork</div>
            <AdminFileUploadZone
              label="Product Cover Artwork *"
              helperText="Square artwork displayed in The Sound Library (JPG, PNG, WebP)."
              accept=".jpg,.jpeg,.png,.webp"
              mediaCategory="artwork"
              isPrivate={false}
              currentUrl={form.artwork_url}
              associatedType="kit"
              associatedId={editingId}
              associatedTitle={form.title}
              onUploaded={(media) => updateField('artwork_url', media.public_url)}
              onClear={() => updateField('artwork_url', '')}
            />
          </div>

          <div className="lg:col-span-8 p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-6">
            <div className="font-mono-tech text-xs text-violet-400 uppercase">
              Section B & C // Private Digital Archives & Optional Public Audio Demo
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <AdminFileUploadZone
                  label="Upload Private Kit Files (ZIP / MIDI / Presets / WAV)"
                  helperText="Supports multiple archives. All paid kit files remain strictly private."
                  accept=".zip,.mid,.midi,.wav,.mp3,.fxp,.fst"
                  mediaCategory="kit_archive"
                  isPrivate={true}
                  associatedType="kit"
                  associatedId={editingId}
                  associatedTitle={form.title}
                  onUploaded={(media) => {
                    const nextFiles = [
                      ...(form.private_files || []),
                      {
                        path: media.storage_path,
                        filename: media.filename,
                        size: media.size_bytes,
                        group_label: 'Main Digital Archive',
                      },
                    ];
                    updateField('private_files', nextFiles);
                  }}
                />

                {form.private_files?.length > 0 && (
                  <div className="space-y-2">
                    {form.private_files.map((pf, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-secondary-app border border-subtle-app flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <div className="truncate">
                            <div className="font-mono-tech truncate">{pf.filename}</div>
                            <div className="text-[10px] text-muted-app">{formatBytes(pf.size)}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'private_files',
                              form.private_files.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-rose-400 hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <AdminFileUploadZone
                  label="Optional Public Audio Demonstration"
                  helperText="Short showcase mix so producers can audition the kit without exposing raw files."
                  accept=".mp3,.wav,.ogg,.m4a"
                  mediaCategory="kit_demo"
                  isPrivate={false}
                  currentUrl={form.demo_audio_url}
                  associatedType="kit"
                  associatedId={editingId}
                  associatedTitle={form.title}
                  onUploaded={async (media, rawFile) => {
                    updateField('demo_audio_url', media.public_url);
                    try {
                      const decoded = await extractWaveformFromFile(rawFile, 72);
                      updateField('demo_waveform_peaks', decoded.peaks);
                      updateField('demo_duration_seconds', decoded.durationSeconds);
                    } catch {
                      // ignore
                    }
                  }}
                  onClear={() => {
                    updateField('demo_audio_url', '');
                    updateField('demo_waveform_peaks', []);
                  }}
                />
                {form.demo_waveform_peaks?.length > 0 && (
                  <div className="p-3 rounded-xl bg-secondary-app border border-subtle-app">
                    <WaveformVisualizer
                      peaks={form.demo_waveform_peaks}
                      progress={1}
                      isActive={true}
                      interactive={false}
                      height={32}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION D: PRODUCT INFORMATION */}
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-5">
          <div className="font-mono-tech text-xs text-violet-400 uppercase">
            Section D // Kit Details & Technical Specifications
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Product Name *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g. OBSIDIAN DRUM VAULT VOL. 1"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Category *</label>
              <select
                value={form.category_name}
                onChange={(e) => updateField('category_name', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Price in RWF *</label>
              <input
                type="number"
                value={form.price_rwf}
                onChange={(e) => updateField('price_rwf', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">URL Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => updateField('slug', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Number of Samples / Files</label>
              <input
                type="number"
                value={form.sample_count}
                onChange={(e) => updateField('sample_count', Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">File Size Label</label>
              <input
                type="text"
                value={form.file_size_label}
                onChange={(e) => updateField('file_size_label', e.target.value)}
                placeholder="420 MB Unzipped"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Version</label>
              <input
                type="text"
                value={form.version}
                onChange={(e) => updateField('version', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Supported Formats</label>
              <input
                type="text"
                value={form.file_formats}
                onChange={(e) => updateField('file_formats', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">DAW Compatibility</label>
              <input
                type="text"
                value={form.compatibility}
                onChange={(e) => updateField('compatibility', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">Short Card Summary</label>
              <input
                type="text"
                value={form.short_description}
                onChange={(e) => updateField('short_description', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Full Description</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">
                Product Contents Breakdown (One folder/item per line)
              </label>
              <textarea
                rows={4}
                value={form.contents_text}
                onChange={(e) => updateField('contents_text', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="sm:col-span-4 flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => updateField('is_featured', e.target.checked)}
                  className="accent-violet-600"
                />
                <span>Feature in Homepage "The Sound Library"</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_available}
                  onChange={(e) => updateField('is_available', e.target.checked)}
                  className="accent-violet-600"
                />
                <span>Available for Purchase</span>
              </label>
            </div>
          </div>
        </div>

        {previewOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-surface-app border border-strong-app rounded-3xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-xs text-violet-400 uppercase">Kit Store Preview</span>
                <button type="button" onClick={() => setPreviewOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="aspect-square rounded-2xl overflow-hidden bg-secondary-app border border-subtle-app">
                {form.artwork_url ? (
                  <img src={form.artwork_url} alt={form.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted-app">
                    No Cover Uploaded
                  </div>
                )}
              </div>
              <div>
                <span className="font-mono-tech text-[10px] text-violet-400 uppercase">
                  {form.category_name}
                </span>
                <div className="font-display text-xl font-bold">{form.title || 'Untitled Sound Kit'}</div>
                <p className="text-xs text-secondary-app mt-1">{form.short_description}</p>
              </div>
              <div className="pt-3 border-t border-subtle-app flex items-center justify-between">
                <span className="font-mono-tech text-xs text-muted-app">{form.sample_count} Files</span>
                <span className="font-mono-tech text-base font-bold">{formatRwf(form.price_rwf)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Sound Kit Management</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Manage drum kits, loop packs, MIDI collections, presets, private ZIP archives, and public demos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm(EMPTY_KIT);
            setDirty(false);
            setEditorOpen(true);
          }}
          className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Kit</span>
        </button>
      </div>

      <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sound kits..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING KITS...</div>
        ) : filteredKits.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">No sound kits found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3.5 px-4">Product</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Price</th>
                  <th className="py-3.5 px-4">Private Files</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Added</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredKits.map((kit) => (
                  <tr key={kit.id} className="hover:bg-elevated-app/50 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {kit.artwork_url ? (
                          <img
                            src={kit.artwork_url}
                            alt={kit.title}
                            className="w-11 h-11 rounded-lg object-cover border border-subtle-app shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-violet-950/40 shrink-0" />
                        )}
                        <div>
                          <div className="font-bold text-sm">{kit.title}</div>
                          <div className="text-[11px] text-muted-app">{kit.sample_count} files</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech">{kit.category_name}</td>
                    <td className="py-3.5 px-4 font-mono-tech font-bold">{formatRwf(kit.price_rwf)}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {(kit.private_files || []).length} archive(s)
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-mono-tech text-[10px] uppercase ${
                          kit.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : kit.status === 'draft'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-zinc-500/20 text-zinc-300'
                        }`}
                      >
                        {kit.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {formatDateShort(kit.created_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(kit)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(kit)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {kit.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(kit, 'published')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(kit, 'draft')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-semibold"
                          >
                            Unpublish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(kit)}
                          className="p-1.5 rounded-lg border border-subtle-app text-rose-400"
                          title="Delete"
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
      </div>
    </div>
  );
}
