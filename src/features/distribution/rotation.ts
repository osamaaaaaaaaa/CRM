import type { RotationMember } from './types';

/** The rotation as the settings screen shows it: the order the database walks. */
export function orderedRotation(members: RotationMember[]): RotationMember[] {
  return members.slice().sort((a, b) => a.rotation_position - b.rotation_position);
}

/** Who the next new lead goes to, given who was assigned last. */
export function nextInRotation(
  members: RotationMember[],
  lastAssignedUserId: string | null
): RotationMember | null {
  const order = orderedRotation(members);
  if (order.length === 0) return null;

  const lastIndex = lastAssignedUserId
    ? order.findIndex((member) => member.user_id === lastAssignedUserId)
    : -1;

  const nextIndex = lastIndex + 1 >= order.length ? 0 : lastIndex + 1;
  return order[nextIndex] ?? null;
}

/** The order starting from whoever is next, so the screen reads like the queue it is. */
export function rotationQueue(
  members: RotationMember[],
  lastAssignedUserId: string | null
): RotationMember[] {
  const order = orderedRotation(members);
  if (order.length === 0) return [];

  const next = nextInRotation(order, lastAssignedUserId);
  if (!next) return order;

  const start = order.findIndex((member) => member.user_id === next.user_id);
  return [...order.slice(start), ...order.slice(0, start)];
}
