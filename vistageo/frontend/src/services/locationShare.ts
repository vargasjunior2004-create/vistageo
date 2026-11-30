import { googleMapsLink } from './maps'

export type LocationShareDetails = {
  kardex: string
  operation?: 'registro' | 'actualización'
  technician?: string | null
  occurredAt?: string | null
  latitude: string | number | null
  longitude: string | number | null
}

export function buildLocationShareMessage(details: LocationShareDetails): string {
  const date = details.occurredAt ? new Date(details.occurredAt) : null
  const location = details.latitude !== null && details.longitude !== null
    ? googleMapsLink(details.latitude, details.longitude)
    : 'Coordenadas GPS no disponibles'
  const message = ['Geo Vista', `Kardex: ${details.kardex}`]
  if (details.operation) message.push(`Operación: ${details.operation === 'registro' ? 'Nuevo registro' : 'Actualización'}`)
  if (details.technician) message.push(`Técnico responsable: ${details.technician}`)
  if (details.occurredAt) {
    message.push(`Fecha y hora: ${date && !Number.isNaN(date.getTime()) ? date.toLocaleString('es-MX') : details.occurredAt}`)
  }
  message.push(`Ubicación GPS: ${location}`)
  return message.join('\n')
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
