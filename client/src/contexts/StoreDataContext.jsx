import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const StoreDataContext = createContext({
  beats: [],
  kits: [],
  categories: [],
  services: [],
  siteContent: {},
  settings: {},
  loading: true,
  error: null,
  refreshStorefront: async () => {},
});

export function StoreDataProvider({ children }) {
  const [data, setData] = useState({
    beats: [],
    kits: [],
    categories: [],
    services: [],
    siteContent: {},
    settings: {},
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshStorefront = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch('/api/public-catalog?type=init');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load A$AP Sky catalog.');
      setData({
        beats: json.beats || [],
        kits: json.kits || [],
        categories: json.categories || [],
        services: json.services || [],
        siteContent: json.siteContent || {},
        settings: json.settings || {},
      });
    } catch (err) {
      console.error('Storefront load error:', err);
      setError(err.message || 'Unable to connect to catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStorefront();
  }, [refreshStorefront]);

  return (
    <StoreDataContext.Provider
      value={{
        ...data,
        loading,
        error,
        refreshStorefront,
      }}
    >
      {children}
    </StoreDataContext.Provider>
  );
}

export const useStoreData = () => useContext(StoreDataContext);
