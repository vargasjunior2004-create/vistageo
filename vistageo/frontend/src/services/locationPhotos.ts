import { apiPhoto } from '../api/client'
import { createRequestTimeout } from './requestTimeout'
import { createResourceCache } from './resourceCache'

const photos = createResourceCache((locationId: number, signal) => {
  const request = createRequestTimeout(signal)
  return request.run(apiPhoto(`/ubicaciones/${locationId}/fotografia`, request.signal))
    .finally(() => request.dispose())
}, { ttlMs: 60_000, maxEntries: 3 })

export const getLocationPhoto = photos.get
export const invalidateLocationPhoto = photos.invalidate
