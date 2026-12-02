import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';

// Official SoundCloud HTML5 Widget Embed with automatic fallback to Native Player
export default function SoundCloudEmbed({ url, displayMode = 'visual', fallbackRender }) {
  const [failed, setFailed] = useState(false);
  const { pausePlayback } = useAudioPlayer();

  const isValidSoundCloudUrl =
    typeof url === 'string' &&
    /^https:\/\/(soundcloud\.com|on\.soundcloud\.com)\/.+/i.test(url.trim());

  if (!isValidSoundCloudUrl || failed) {
    return fallbackRender ? (
      fallbackRender()
    ) : (
      <div className="p-4 rounded-xl border border-subtle-app bg-secondary-app text-xs text-secondary-app flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
        <span>SoundCloud stream unavailable; switched to native preview fallback.</span>
      </div>
    );
  }

  const isVisual = displayMode !== 'classic';
  const embedSrc = `https://w.soundcloud.com/player/?url=${encodeURIComponent(
    url.trim()
  )}&color=%238B5CF6&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=${
    isVisual ? 'true' : 'false'
  }`;

  return (
    <div
      onFocus={pausePlayback}
      className="w-full rounded-xl overflow-hidden border border-subtle-app bg-black/40"
    >
      <iframe
        data-soundcloud-embed="true"
        title="SoundCloud Audio Player"
        width="100%"
        height={isVisual ? '300' : '166'}
        scrolling="no"
        frameBorder="no"
        allow="autoplay"
        src={embedSrc}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
