import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Lock,
  Globe,
  Download,
  Edit3,
  Search,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatBytes, formatDateTime, formatRwf } from '../../lib/formatters';

// ============================================================================
// 1. ADMIN CATEGORIES MODULE
// ============================================================================
export function AdminCategoriesPage() {
  const { adminFetch } = useAdminAuth();
  const { refreshStorefront } = useStoreData();
  const { notify } = useToast();

  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [type, setType] = useState('kit');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await adminFetch('/api/admin-manage?resource=categories');
      setCategories(data || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await adminFetch('/api/admin-manage?resource=categories', {
        method: 'POST',
        body: JSON.stringify({ name, type, description, sort_order: sortOrder }),
      });
      setName('');
      setDescription('');
      notify('Category created.', 'success');
      await load();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const toggleActive = async (cat) => {
    try {
      await adminFetch('/api/admin-manage?resource=categories', {
        method: 'PUT',
        body: JSON.stringify({ id: cat.id, is_active: !cat.is_active }),
      });
      notify(
        `Category "${cat.name}" ${!cat.is_active ? 'activated' : 'deactivated (products preserved)'}.`,
        'success'
      );
      await load();
      await refreshStorefront();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Product Categories</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Create, reorder, or deactivate categories. Deactivating a category never deletes associated products.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="p-5 rounded-2xl bg-surface-app border border-subtle-app grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Category Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Afro-Synth Packs"
            className="w-full px-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Catalog Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          >
            <option value="kit">Sound Kit Category</option>
            <option value="beat_genre">Beat Genre</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Order</label>
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Category</span>
        </button>
      </form>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
              <th className="py-3 px-4">Order</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">State</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="py-3 px-4 font-mono-tech">{cat.sort_order}</td>
                <td className="py-3 px-4 font-bold">{cat.name}</td>
                <td className="py-3 px-4 font-mono-tech text-violet-400">{cat.type}</td>
                <td className="py-3 px-4">
                  <span
                    className={`px-2 py-0.5 rounded font-mono-tech text-[10px] uppercase ${
                      cat.is_active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-600/30 text-zinc-300'
                    }`}
                  >
                    {cat.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(cat)}
                    className="px-3 py-1 rounded-lg border border-subtle-app text-xs font-semibold"
                  >
                    {cat.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 2. ADMIN REUSABLE LICENSE TEMPLATES MODULE
// ============================================================================
export function AdminLicensesPage() {
  const { adminFetch } = useAdminAuth();
  const { notify, confirmAction } = useToast();

  const [templates, setTemplates] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await adminFetch('/api/admin-manage?resource=license_templates');
      setTemplates(data || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing.id) {
        await adminFetch('/api/admin-manage?resource=license_templates', {
          method: 'PUT',
          body: JSON.stringify({ id: editing.id, template: editing }),
        });
      } else {
        await adminFetch('/api/admin-manage?resource=license_templates', {
          method: 'POST',
          body: JSON.stringify({ template: editing }),
        });
      }
      notify('License template saved.', 'success');
      setEditing(null);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Reusable License Templates</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Default templates pre-populate new beats. Individual beats can override any term; historical orders preserve exact accepted snapshots.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: 'Custom License Tier',
              tier_type: 'Custom',
              default_price_rwf: 75000,
              description: '',
              streaming_limit: '500,000 Streams',
              distribution_limit: '10,000 Copies',
              credit_requirement: 'Prod. by A$AP Sky',
              delivery_formats: '24-Bit WAV + MP3',
              full_terms: '',
              is_active: true,
              sort_order: templates.length,
            })
          }
          className="px-4 py-2.5 rounded-xl bg-violet-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>New Template</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="p-6 rounded-2xl bg-surface-app border border-violet-500/40 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Template Name *</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tier Type</label>
              <select
                value={editing.tier_type}
                onChange={(e) => setEditing({ ...editing, tier_type: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              >
                <option value="Basic">Basic</option>
                <option value="Premium">Premium</option>
                <option value="Unlimited">Unlimited</option>
                <option value="Exclusive">Exclusive</option>
                <option value="Custom">Custom</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default RWF Price *</label>
              <input
                type="number"
                value={editing.default_price_rwf}
                onChange={(e) => setEditing({ ...editing, default_price_rwf: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Delivery Formats</label>
              <input
                type="text"
                value={editing.delivery_formats || ''}
                onChange={(e) => setEditing({ ...editing, delivery_formats: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Streaming Limit</label>
              <input
                type="text"
                value={editing.streaming_limit || ''}
                onChange={(e) => setEditing({ ...editing, streaming_limit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Distribution Limit</label>
              <input
                type="text"
                value={editing.distribution_limit || ''}
                onChange={(e) => setEditing({ ...editing, distribution_limit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Short Description</label>
              <input
                type="text"
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold mb-1">Default Full Contract Terms</label>
              <textarea
                rows={3}
                value={editing.full_terms || ''}
                onChange={(e) => setEditing({ ...editing, full_terms: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-xl border border-subtle-app text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
            >
              Save Template
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {templates.map((t) => (
          <div key={t.id} className="p-5 rounded-2xl bg-surface-app border border-subtle-app space-y-2">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono-tech text-[10px] uppercase text-violet-400">
                  {t.tier_type}
                </span>
                <h3 className="font-bold text-base">{t.name}</h3>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(t)}
                  className="p-1.5 rounded-lg border border-subtle-app"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: `Delete template "${t.name}"?`,
                      message: 'Existing beats and historical orders will remain unaffected.',
                      confirmLabel: 'Delete',
                      danger: true,
                    });
                    if (!ok) return;
                    await adminFetch('/api/admin-manage?resource=license_templates', {
                      method: 'DELETE',
                      body: JSON.stringify({ id: t.id }),
                    });
                    load();
                  }}
                  className="p-1.5 rounded-lg border border-subtle-app text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="font-mono-tech text-lg font-bold">{formatRwf(t.default_price_rwf)}</div>
            <div className="text-xs text-secondary-app">{t.description}</div>
            <div className="text-[11px] font-mono-tech text-muted-app">
              {t.delivery_formats} • {t.streaming_limit}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 3. ADMIN MEDIA LIBRARY MODULE
// ============================================================================
export function AdminMediaLibraryPage() {
  const { adminFetch } = useAdminAuth();
  const { notify, confirmAction } = useToast();

  const [files, setFiles] = useState([]);
  const [category, setCategory] = useState('all');
  const [visibility, setVisibility] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch(
        `/api/admin-upload?category=${category}&visibility=${visibility}`
      );
      setFiles(data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, category, visibility, notify]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleTestPrivateDownload = async (mediaId) => {
    try {
      const res = await adminFetch(`/api/download?admin_media_id=${mediaId}`);
      if (res.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (file) => {
    const ok = await confirmAction({
      title: `Delete "${file.filename}"?`,
      message: 'Files linked to active products or historical customer orders cannot be deleted.',
      confirmLabel: 'Delete File',
      danger: true,
    });
    if (!ok) return;
    try {
      await adminFetch('/api/admin-upload', {
        method: 'DELETE',
        body: JSON.stringify({ id: file.id }),
      });
      notify('Media file removed.', 'success');
      loadFiles();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Media & Vault Library</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Inspect public CDN assets and private vault master/ZIP files with safe-deletion protection.
          </p>
        </div>

        <div className="flex gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-app border border-subtle-app text-xs"
          >
            <option value="all">All Categories</option>
            <option value="artwork">Artwork</option>
            <option value="beat_preview">Beat Previews</option>
            <option value="beat_master">Beat Private Masters</option>
            <option value="kit_archive">Kit Private Archives</option>
            <option value="kit_demo">Kit Audio Demos</option>
            <option value="studio_photo">Studio Photos</option>
          </select>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            className="px-3 py-2 rounded-xl bg-surface-app border border-subtle-app text-xs"
          >
            <option value="all">Public & Private</option>
            <option value="public">Public Only</option>
            <option value="private">Private Vault Only</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING MEDIA...</div>
        ) : files.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">No media records found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4">Classification</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Associated Product</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {files.map((f) => (
                  <tr key={f.id}>
                    <td className="py-3 px-4 font-mono-tech font-semibold max-w-xs truncate">
                      {f.filename}
                    </td>
                    <td className="py-3 px-4">
                      {f.is_private ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono-tech text-[10px] uppercase">
                          <Lock className="w-3 h-3" /> Private
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 font-mono-tech text-[10px] uppercase">
                          <Globe className="w-3 h-3" /> Public
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-tech">{f.media_category}</td>
                    <td className="py-3 px-4 font-mono-tech text-muted-app">
                      {formatBytes(f.size_bytes)}
                    </td>
                    <td className="py-3 px-4">{f.associated_title || 'Unassigned'}</td>
                    <td className="py-3 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(f.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex gap-1.5">
                        {f.is_private ? (
                          <button
                            type="button"
                            onClick={() => handleTestPrivateDownload(f.id)}
                            className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                            title="Generate 60s Admin Signed Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          f.public_url && (
                            <a
                              href={f.public_url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                            >
                              <Globe className="w-3.5 h-3.5" />
                            </a>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(f)}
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

// ============================================================================
// 4. ADMIN ACTIVITY LOGS MODULE
// ============================================================================
export function AdminActivityLogsPage() {
  const { adminFetch } = useAdminAuth();
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminFetch('/api/admin-manage?resource=activity')
      .then((res) => setLogs(res || []))
      .finally(() => setLoading(false));
  }, [adminFetch]);

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      l.action?.toLowerCase().includes(q) ||
      l.admin_username?.toLowerCase().includes(q) ||
      l.entity_type?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Administrative Audit Logs</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Chronological audit trail of logins, product mutations, booking approvals, download revocations, and settings changes.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search actions or entities..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface-app border border-subtle-app text-xs"
        />
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING AUDIT LOG...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Administrator</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(l.created_at)}
                    </td>
                    <td className="py-3 px-4 font-mono-tech text-violet-400">{l.admin_username}</td>
                    <td className="py-3 px-4 font-semibold">{l.action}</td>
                    <td className="py-3 px-4 font-mono-tech">
                      {l.entity_type || '—'} {l.entity_id ? `#${l.entity_id}` : ''}
                    </td>
                    <td className="py-3 px-4 text-secondary-app">{l.details || '—'}</td>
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
