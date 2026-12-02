import { useEffect, useMemo, useState } from 'react';
import { Search, LayoutGrid, List, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import BeatCard from '../components/public/BeatCard';
import LicensePickerModal from '../components/public/LicensePickerModal';
import { updatePageMeta } from '../lib/formatters';

export default function BeatsPage() {
  const { beats, loading } = useStoreData();

  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('all');
  const [musicalKey, setMusicalKey] = useState('all');
  const [minBpm, setMinBpm] = useState('');
  const [maxBpm, setMaxBpm] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('newest');
  const [layout, setLayout] = useState('grid');
  const [activeLicenseBeat, setActiveLicenseBeat] = useState(null);

  useEffect(() => {
    updatePageMeta({
      title: 'Beat Marketplace',
      description:
        'Browse, audition real waveforms, and license studio-mixed beats by A$AP Sky.',
    });
  }, []);

  const genres = useMemo(
    () => Array.from(new Set(beats.map((b) => b.genre).filter(Boolean))).sort(),
    [beats]
  );

  const keys = useMemo(
    () => Array.from(new Set(beats.map((b) => b.musical_key).filter(Boolean))).sort(),
    [beats]
  );

  const filteredBeats = useMemo(() => {
    let result = [...beats];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (b) =>
          b.title?.toLowerCase().includes(q) ||
          b.genre?.toLowerCase().includes(q) ||
          b.mood?.toLowerCase().includes(q) ||
          (Array.isArray(b.tags) && b.tags.some((t) => t.toLowerCase().includes(q)))
      );
    }

    if (genre !== 'all') {
      result = result.filter((b) => b.genre === genre);
    }

    if (musicalKey !== 'all') {
      result = result.filter((b) => b.musical_key === musicalKey);
    }

    if (minBpm !== '') {
      result = result.filter((b) => Number(b.bpm) >= Number(minBpm));
    }

    if (maxBpm !== '') {
      result = result.filter((b) => Number(b.bpm) <= Number(maxBpm));
    }

    if (maxPrice !== '') {
      result = result.filter((b) => Number(b.starting_price_rwf) <= Number(maxPrice));
    }

    if (featuredOnly) {
      result = result.filter((b) => b.is_featured);
    }

    result.sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
      if (sortBy === 'price_asc') return Number(a.starting_price_rwf) - Number(b.starting_price_rwf);
      if (sortBy === 'price_desc') return Number(b.starting_price_rwf) - Number(a.starting_price_rwf);
      if (sortBy === 'featured') return Number(b.is_featured) - Number(a.is_featured);
      return new Date(b.created_at) - new Date(a.created_at);
    });

    return result;
  }, [beats, search, genre, musicalKey, minBpm, maxBpm, maxPrice, featuredOnly, sortBy]);

  const hasActiveFilters =
    search !== '' ||
    genre !== 'all' ||
    musicalKey !== 'all' ||
    minBpm !== '' ||
    maxBpm !== '' ||
    maxPrice !== '' ||
    featuredOnly ||
    sortBy !== 'newest';

  const resetFilters = () => {
    setSearch('');
    setGenre('all');
    setMusicalKey('all');
    setMinBpm('');
    setMaxBpm('');
    setMaxPrice('');
    setFeaturedOnly(false);
    setSortBy('newest');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-subtle-app">
        <div>
          <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-2">
            A$AP SKY // INSTRUMENTAL CATALOG
          </div>
          <h1 className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-tight">
            BEAT MARKETPLACE
          </h1>
          <p className="mt-3 text-secondary-app max-w-xl text-sm sm:text-base">
            Audition high-definition previews with interactive waveform scrubbing, compare license tiers, and unlock untagged studio masters.
          </p>
        </div>

        {/* Layout Switcher */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setLayout('grid')}
            className={`p-2.5 rounded-xl border transition ${
              layout === 'grid'
                ? 'bg-violet-600 text-white border-violet-500'
                : 'bg-surface-app border-subtle-app text-secondary-app hover:text-primary-app'
            }`}
            aria-label="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setLayout('list')}
            className={`p-2.5 rounded-xl border transition ${
              layout === 'list'
                ? 'bg-violet-600 text-white border-violet-500'
                : 'bg-surface-app border-subtle-app text-secondary-app hover:text-primary-app'
            }`}
            aria-label="Studio list view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-Filter Discovery Console */}
      <div className="mt-8 p-4 sm:p-5 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, mood, or tag..."
              aria-label="Search beats"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm text-primary-app placeholder:text-muted-app"
            />
          </div>

          {/* Genre */}
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            aria-label="Filter by genre"
            className="px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm text-primary-app"
          >
            <option value="all">All Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          {/* Musical Key */}
          <select
            value={musicalKey}
            onChange={(e) => setMusicalKey(e.target.value)}
            aria-label="Filter by musical key"
            className="px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm text-primary-app"
          >
            <option value="all">All Keys</option>
            {keys.map((k) => (
              <option key={k} value={k}>
                Key: {k}
              </option>
            ))}
          </select>

          {/* BPM Range */}
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min="40"
              max="240"
              value={minBpm}
              onChange={(e) => setMinBpm(e.target.value)}
              placeholder="Min BPM"
              aria-label="Minimum BPM"
              className="w-1/2 px-2.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech text-primary-app"
            />
            <input
              type="number"
              min="40"
              max="240"
              value={maxBpm}
              onChange={(e) => setMaxBpm(e.target.value)}
              placeholder="Max BPM"
              aria-label="Maximum BPM"
              className="w-1/2 px-2.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech text-primary-app"
            />
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort beats"
            className="px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm text-primary-app"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="featured">Featured First</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-subtle-app text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-violet-400" />
              <span className="text-muted-app">Max Starting Price (RWF):</span>
              <input
                type="number"
                step="5000"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Any"
                className="w-28 px-2.5 py-1 rounded-lg bg-secondary-app border border-subtle-app font-mono-tech text-primary-app"
              />
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer text-secondary-app hover:text-primary-app">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => setFeaturedOnly(e.target.checked)}
                className="accent-violet-600 rounded"
              />
              <span>Featured Only</span>
            </label>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-tech text-muted-app">
              SHOWING {filteredBeats.length} OF {beats.length} BEATS
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-violet-400 hover:text-violet-300 font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="aspect-[4/5] rounded-2xl bg-surface-app border border-subtle-app animate-pulse"
              />
            ))}
          </div>
        ) : filteredBeats.length === 0 ? (
          <div className="rounded-3xl bg-surface-app border border-subtle-app p-14 text-center">
            <h2 className="font-display text-2xl font-bold">No matching beats found</h2>
            <p className="mt-2 text-sm text-secondary-app max-w-md mx-auto">
              Adjust your search terms, BPM range, musical key, or price filter to explore more of the catalog.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold uppercase tracking-wider"
            >
              Reset All Filters
            </button>
          </div>
        ) : layout === 'list' ? (
          <div className="space-y-3">
            {filteredBeats.map((beat) => (
              <BeatCard
                key={beat.id}
                beat={beat}
                layout="list"
                onSelectLicense={(b) => setActiveLicenseBeat(b)}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBeats.map((beat) => (
              <BeatCard
                key={beat.id}
                beat={beat}
                layout="grid"
                onSelectLicense={(b) => setActiveLicenseBeat(b)}
              />
            ))}
          </div>
        )}
      </div>

      {activeLicenseBeat && (
        <LicensePickerModal
          beat={activeLicenseBeat}
          onClose={() => setActiveLicenseBeat(null)}
        />
      )}
    </div>
  );
}
