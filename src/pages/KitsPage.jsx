import { useEffect, useMemo, useState } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import KitCard from '../components/public/KitCard';
import { updatePageMeta } from '../lib/formatters';

const BASE_KIT_CATEGORIES = [
  'Drum Kits',
  'Loop Kits',
  'MIDI Packs',
  'Presets',
  'Sample Packs',
  'Vocal Packs',
  'Other Digital Products',
];

export default function KitsPage() {
  const { kits, categories, loading } = useStoreData();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => {
    updatePageMeta({
      title: 'The Sound Library — Sound Kits',
      description:
        'Premium drum kits, loop packs, MIDI collections, presets, and vocal packs crafted by A$AP Sky.',
    });
  }, []);

  const allCategoryNames = useMemo(() => {
    const dbNames = categories.filter((c) => c.type === 'kit').map((c) => c.name);
    const kitNames = kits.map((k) => k.category_name).filter(Boolean);
    return Array.from(new Set([...BASE_KIT_CATEGORIES, ...dbNames, ...kitNames]));
  }, [categories, kits]);

  const filteredKits = useMemo(() => {
    let list = [...kits];
    if (selectedCategory !== 'all') {
      list = list.filter((k) => k.category_name === selectedCategory);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (k) =>
          k.title?.toLowerCase().includes(q) ||
          k.short_description?.toLowerCase().includes(q) ||
          k.category_name?.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      if (sortBy === 'price_asc') return Number(a.price_rwf) - Number(b.price_rwf);
      if (sortBy === 'price_desc') return Number(b.price_rwf) - Number(a.price_rwf);
      return new Date(b.created_at) - new Date(a.created_at);
    });
    return list;
  }, [kits, selectedCategory, search, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="pb-10 border-b border-subtle-app">
        <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-2">
          A$AP SKY // DIGITAL SOUND DESIGN
        </div>
        <h1 className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-tight">
          THE SOUND LIBRARY
        </h1>
        <p className="mt-3 text-secondary-app max-w-2xl text-sm sm:text-base">
          Custom-engineered drums, melodic loops, MIDI progressions, synth presets, and vocal textures built for modern records.
        </p>
      </div>

      {/* Category Pills + Search */}
      <div className="mt-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
              selectedCategory === 'all'
                ? 'bg-violet-600 text-white'
                : 'bg-surface-app border border-subtle-app text-secondary-app hover:text-primary-app'
            }`}
          >
            All Sound Kits
          </button>
          {allCategoryNames.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-violet-600 text-white'
                  : 'bg-surface-app border border-subtle-app text-secondary-app hover:text-primary-app'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search kits, textures, formats..."
              aria-label="Search sound kits"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface-app border border-subtle-app text-sm text-primary-app"
            />
          </div>

          <div className="flex items-center gap-3">
            {(selectedCategory !== 'all' || search !== '') && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 text-xs text-violet-400 font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort sound kits"
              className="px-3.5 py-2.5 rounded-xl bg-surface-app border border-subtle-app text-sm text-primary-app"
            >
              <option value="newest">Newest Releases</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Kits Grid */}
      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="aspect-square rounded-2xl bg-surface-app border border-subtle-app animate-pulse"
              />
            ))}
          </div>
        ) : filteredKits.length === 0 ? (
          <div className="rounded-3xl bg-surface-app border border-subtle-app p-14 text-center">
            <h2 className="font-display text-2xl font-bold">No sound kits match this filter</h2>
            <p className="mt-2 text-sm text-secondary-app">
              Try selecting "All Sound Kits" or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredKits.map((kit) => (
              <KitCard key={kit.id} kit={kit} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
