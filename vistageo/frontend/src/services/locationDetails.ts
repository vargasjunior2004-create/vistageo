import { apiRequest } from '../api/client'
import type { LocationRevision, LocationUpdateAudit } from '../types/api'
import { createRequestTimeout } from './requestTimeout'
import { createResourceCache } from './resourceCache'

const updateHistory = createResourceCache<string, LocationUpdateAudit[]>((key, signal) => {
  const [locationId, offset] = key.split(':')
  const request = createRequestTimeout(signal)
  return request.run(apiRequest<LocationUpdateAudit[]>(
    `/ubicaciones/${locationId}/actualizaciones?limit=26&offset=${offset}`,
    { signal: request.signal, activity: offset === '0' },
  )).finally(() => request.dispose())
}, { ttlMs: 15_000, maxEntries: 12 })

const revisions = createResourceCache<string, LocationRevision[]>((key, signal) => {
  const [locationId, revisionId] = key.split(':')
  const path = revisionId === 'all'
    ? `/ubicaciones/${locationId}/revisiones`
    : `/ubicaciones/${locationId}/revisiones?revision_id=${revisionId}`
  const request = createRequestTimeout(signal)
  return request.run(apiRequest<LocationRevision[]>(path, { signal: request.signal, activity: revisionId === 'all' }))
    .finally(() => request.dispose())
}, { ttlMs: 15_000, maxEntries: 12 })

export function getLocationUpdates(locationId: number, offset: number, signal: AbortSignal) {
  return updateHistory.get(`${locationId}:${offset}`, signal)
}

export function getLocationRevisions(locationId: number, revisionId: number | null, signal: AbortSignal) {
  return revisions.get(`${locationId}:${revisionId ?? 'all'}`, signal)
}

export function invalidateLocationUpdates(locationId: number): void {
  updateHistory.invalidateWhere((key) => key.startsWith(`${locationId}:`))
}

export function invalidateLocationRevisions(locationId: number): void {
  revisions.invalidateWhere((key) => key.startsWith(`${locationId}:`))
}
