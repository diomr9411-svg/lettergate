import { Cloud, CloudOff, Cpu, Download, ShieldCheck, WifiOff } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { cloudConfigured, cloudDisabledByBuild } from '../lib/config';
import type { NanoAvailability } from '../lib/nano';

interface Props {
  nano: NanoAvailability;
  progress: number | null;
  online: boolean;
  onDownload: () => void;
}

/** Two small statuses: the AI on this device, and the cloud. */
export function EnvStatus({ nano, progress, online, onDownload }: Props) {
  const downloading = progress !== null;
  return (
    <div className="row">
      {nano === 'available' && (
        <Badge tone="device" icon={<ShieldCheck className="icon" aria-hidden="true" />}>
          On-device AI ready
        </Badge>
      )}
      {(nano === 'downloadable' || downloading) && (
        <>
          <Badge icon={<Cpu className="icon" aria-hidden="true" />}>On-device AI needs a one-time download</Badge>
          <Button
            tone="primary"
            icon={<Download className="icon" aria-hidden="true" />}
            loading={downloading}
            pendingLabel={`Downloading ${Math.round((progress ?? 0) * 100)}%`}
            onClick={onDownload}
          >
            Download (a few GB, once)
          </Button>
        </>
      )}
      {nano === 'downloading' && !downloading && <Badge icon={<Cpu className="icon" aria-hidden="true" />}>On-device AI is downloading</Badge>}
      {(nano === 'unavailable' || nano === 'api-missing') && !downloading && (
        <Badge icon={<Cpu className="icon" aria-hidden="true" />}>On-device AI is not available in this browser</Badge>
      )}

      {!cloudConfigured && (
        <Badge icon={<CloudOff className="icon" aria-hidden="true" />}>
          {cloudDisabledByBuild ? 'Cloud help is turned off' : 'Cloud help is not set up'}
        </Badge>
      )}
      {cloudConfigured && !online && (
        <Badge tone="warning" icon={<WifiOff className="icon" aria-hidden="true" />}>
          Offline
        </Badge>
      )}
      {cloudConfigured && online && <Badge icon={<Cloud className="icon" aria-hidden="true" />}>Cloud help available</Badge>}
    </div>
  );
}
