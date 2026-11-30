import { googleMapsLink } from './maps'

export type LocationShareDetails = {
  kardex: string
  operation: 'registro' | 'actualización'
  technician: string
  occurredAt: string
  latitude: string | number | null
  longitude: string | number | null
}

export function buildLocationShareMessage(details: LocationShareDetails): string {
  const date = new Date(details.occurredAt)
  const location = details.latitude !== null && details.longitude !== null
    ? googleMapsLink(details.latitude, details.longitude)
    : 'Coordenadas GPS no disponibles'
  return [
    'Geo Vista',
    `Kardex: ${details.kardex}`,
    `Operación: ${details.operation === 'registro' ? 'Nuevo registro' : 'Actualización'}`,
    `Técnico responsable: ${details.technician}`,
    `Fecha y hora: ${Number.isNaN(date.getTime()) ? details.occurredAt : date.toLocaleString('es-MX')}`,
    `Ubicación GPS: ${location}`,
  ].join('\n')
}

export function prepareLocationShareFile(blob: Blob, kardex: string): File {
  if (!blob.size) throw new Error('La fotografía está vacía.')
  const safeKardex = kardex.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-|-$/g, '') || 'fachada'
  return new File([blob], `geo-vista-${safeKardex}.webp`, {
    type: 'image/webp',
    lastModified: Date.now(),
  })
}

export function isShareCancellation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}
