import { Cloud, History, ShieldCheck } from 'lucide-react';
import { Badge } from '../ui/Badge';
import type { Where } from '../lib/ledger';

/** Says where a step ran. Words and icon carry the meaning; colour only repeats it. */
export function WhereBadge({ where }: { where: Where }) {
  if (where === 'in_cloud') {
    return (
      <Badge tone="cloud" icon={<Cloud className="icon" aria-hidden="true" />}>
        Cloud, masked text only
      </Badge>
    );
  }
  if (where === 'recorded') {
    return (
      <Badge icon={<History className="icon" aria-hidden="true" />}>Recorded example, no AI ran just now</Badge>
    );
  }
  return (
    <Badge tone="device" icon={<ShieldCheck className="icon" aria-hidden="true" />}>
      {where === 'rules' ? 'On your device, rules' : 'On your device'}
    </Badge>
  );
}
