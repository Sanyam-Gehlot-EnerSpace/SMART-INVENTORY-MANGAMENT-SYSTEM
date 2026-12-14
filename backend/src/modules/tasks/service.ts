import type { AuthUser } from '../../lib/types.js';
import { getAllowedLocationIds } from '../../middleware/location-scope.js';
import * as repo from './repo.js';

export interface SerializedTask {
  id: string;
  type: 'RECEIVE_TRANSFER' | 'FIX_REQUEST';
  refId: string;
  title: string;
  locationId: string;
  itemCount: number;
  priority: 'NORMAL' | 'HIGH';
  createdAt: string;
}

export async function getMyTasks(user: AuthUser): Promise<SerializedTask[]> {
  const allowedLocationIds = getAllowedLocationIds(user);

  const [incomingTransfers, sentBackRequests] = await Promise.all([
    repo.findIncomingTransfersForLocations(allowedLocationIds),
    repo.findSentBackRequestsForUser(user.id),
  ]);

  const transferTasks: SerializedTask[] = incomingTransfers.map((trf) => ({
    id: trf.id,
    type: 'RECEIVE_TRANSFER',
    refId: trf.id,
    title: `Receive ${trf.number} from ${trf.fromLocation.name}`,
    locationId: trf.toLocationId,
    itemCount: trf.lines.length,
    priority: 'HIGH',
    createdAt: trf.createdAt.toISOString(),
  }));

  const requestTasks: SerializedTask[] = sentBackRequests.map((req) => ({
    id: req.id,
    type: 'FIX_REQUEST',
    refId: req.id,
    title: `Fix ${req.type} request${req.item ? ` for ${req.item.name}` : ''}`,
    locationId: req.locationId,
    itemCount: 1,
    priority: 'NORMAL',
    createdAt: req.createdAt.toISOString(),
  }));

  return [...transferTasks, ...requestTasks].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}
