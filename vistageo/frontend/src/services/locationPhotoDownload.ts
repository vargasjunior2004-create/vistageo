export function prepareLocationPhotoDownload(blob: Blob, kardex: string): { blob: Blob; fileName: string } {
  if (!blob.size || blob.type.toLowerCase() !== 'image/webp') {
    throw new Error('La fotografía original no está disponible en formato WebP.')
  }
  const safeKardex = kardex.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^[_\-.]+|[_\-.]+$/g, '') || 'sin-kardex'
  return { blob, fileName: `fachada_${safeKardex}.webp` }
}
