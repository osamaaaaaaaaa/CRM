import { minorToEgpInput } from '../../lib/format';
import type { Broker } from './types';

/**
 * The broker's own default cut, in the shape the deal form's two commission fields hold.
 *
 * A broker is paid one way or the other: a percentage of the deal or a fixed amount. The deal
 * stores whichever the broker's record says, so picking a broker has to fill the same two fields
 * a person would type into — otherwise the screen shows one thing and the save writes another.
 */
export interface BrokerCommissionDefaults {
  type: 'percent' | 'amount';
  /** The percentage as the field shows it, or '' when the broker has no percentage. */
  percent: string;
  /** The amount in pounds as the field shows it, or '' when the broker has no amount. */
  amountEgp: string;
}

export function brokerCommissionDefaults(
  broker: Broker | undefined | null
): BrokerCommissionDefaults {
  if (!broker) return { type: 'percent', percent: '', amountEgp: '' };
  const type = broker.commission_type === 'amount' ? 'amount' : 'percent';
  return {
    type,
    percent:
      type === 'percent' && broker.commission_percent !== null
        ? String(broker.commission_percent)
        : '',
    amountEgp:
      type === 'amount' && broker.commission_amount_minor !== null
        ? minorToEgpInput(broker.commission_amount_minor)
        : '',
  };
}
