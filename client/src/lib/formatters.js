export function formatRwf(amount, currency = 'RWF') {
  const num = Number(amount || 0);
  return `${num.toLocaleString('en-US')} ${currency}`;
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 KB';
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateShort(isoString) {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Kigali',
    }).format(new Date(isoString));
  } catch {
    return String(isoString).slice(0, 10);
  }
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Africa/Kigali',
    }).format(new Date(isoString));
  } catch {
    return String(isoString);
  }
}

export function updatePageMeta({ title, description, image, noindex = false }) {
  const fullTitle = title ? `${title} — A$AP Sky` : 'A$AP Sky — Sound Is My Language';
  document.title = fullTitle;

  const setMeta = (selector, attrName, attrVal, content) => {
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrVal);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  const desc =
    description ||
    'A$AP Sky — Independent music producer, beat marketplace, premium digital sound kits, and studio audio engineering in Kigali, Rwanda.';

  setMeta('meta[name="description"]', 'name', 'description', desc);
  setMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle);
  setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
  if (image) {
    setMeta('meta[property="og:image"]', 'property', 'og:image', image);
  }
  setMeta(
    'meta[name="robots"]',
    'name',
    'robots',
    noindex ? 'noindex, nofollow' : 'index, follow'
  );
}
