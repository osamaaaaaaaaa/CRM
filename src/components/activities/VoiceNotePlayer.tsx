import { useState } from 'react';
import { t } from '../../i18n';
import { voiceNoteUrl } from '../../features/activities/voiceApi';
import { Button } from '../ui/Button';
import { PlayIcon } from '../ui/Icons';

/**
 * The recording behind one comment, played through a short-lived signed URL.
 *
 * The URL is fetched on the first press rather than for every row: a log of fifty entries
 * should not ask the storage API fifty times to draw itself.
 */
export function VoiceNotePlayer({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function open() {
    setLoading(true);
    setFailed(false);
    const signed = await voiceNoteUrl(path);
    setLoading(false);
    if (!signed) {
      setFailed(true);
      return;
    }
    setUrl(signed);
  }

  if (url) {
    return <audio controls autoPlay src={url} className="mt-1 h-8 w-full max-w-xs" />;
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" onClick={() => void open()} disabled={loading}>
        <PlayIcon />
        {loading ? t.followUp.voice.loadingAudio : t.followUp.voice.play}
      </Button>
      {failed ? <span className="text-xs text-rose-600">{t.followUp.voice.playFailed}</span> : null}
    </div>
  );
}
