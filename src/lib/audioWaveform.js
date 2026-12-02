// Real PCM audio decoding & waveform generation using Web Audio API
const waveformMemoryCache = new Map();

export async function extractWaveformFromArrayBuffer(arrayBuffer, barCount = 96) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const totalSamples = channelData.length;
    const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
    const rawPeaks = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      let sumSquares = 0;
      let peak = 0;
      let count = 0;
      for (let j = 0; j < blockSize && start + j < totalSamples; j += 4) {
        const sample = Math.abs(channelData[start + j]);
        if (sample > peak) peak = sample;
        sumSquares += sample * sample;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
      rawPeaks.push(peak * 0.65 + rms * 0.35);
    }

    const maxPeak = Math.max(...rawPeaks, 0.01);
    const normalized = rawPeaks.map((v) =>
      Number(Math.max(0.08, Math.min(1, v / maxPeak)).toFixed(3))
    );

    const durationSeconds = Math.round(audioBuffer.duration);
    return { peaks: normalized, durationSeconds };
  } finally {
    try {
      await ctx.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function extractWaveformFromFile(file, barCount = 96) {
  const buf = await file.arrayBuffer();
  return extractWaveformFromArrayBuffer(buf, barCount);
}

export async function extractWaveformFromUrl(url, barCount = 96) {
  if (!url) return null;
  if (waveformMemoryCache.has(url)) {
    return waveformMemoryCache.get(url);
  }
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('Failed to fetch audio stream for waveform analysis.');
  const buf = await res.arrayBuffer();
  const decoded = await extractWaveformFromArrayBuffer(buf, barCount);
  waveformMemoryCache.set(url, decoded);
  return decoded;
}

// Genuine Supabase Storage upload with byte-level XHR progress + fallback
export async function uploadAdminMediaFile({
  file,
  mediaCategory,
  token,
  associatedType = null,
  associatedId = null,
  associatedTitle = null,
  onProgress,
}) {
  if (!file) throw new Error('No file selected.');
  if (onProgress) onProgress(2);

  // Request signed upload URL from protected backend
  const initRes = await fetch('/api/admin-upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      action: 'create_upload_url',
      filename: file.name,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      media_category: mediaCategory,
      associated_type: associatedType,
      associated_id: associatedId,
      associated_title: associatedTitle,
    }),
  });

  const initData = await initRes.json();
  if (!initRes.ok) {
    throw new Error(initData.error || 'Upload initialization failed.');
  }

  // Upload binary directly to Supabase Storage signed URL with real progress tracking
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', initData.signed_url, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(95, Math.max(5, Math.round((evt.loaded / evt.total) * 92)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to storage.'));
    xhr.send(file);
  });

  // Confirm upload & register in media_files table
  const confirmRes = await fetch('/api/admin-upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      action: 'confirm_upload',
      filename: file.name,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      media_category: mediaCategory,
      storage_path: initData.storage_path,
      associated_type: associatedType,
      associated_id: associatedId,
      associated_title: associatedTitle,
    }),
  });

  const confirmed = await confirmRes.json();
  if (!confirmRes.ok) {
    throw new Error(confirmed.error || 'Failed to register uploaded file.');
  }

  if (onProgress) onProgress(100);
  return confirmed;
}
