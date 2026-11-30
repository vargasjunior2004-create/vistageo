export function prepareLocationPhotoFile(blob: Blob): File {
  if (!blob.size) throw new Error('La fotografía está vacía.')
  const type = blob.type || 'image/webp'
  const extension = type === 'image/jpeg' ? 'jpg' : type.split('/')[1] || 'img'
  return new File([blob], `fachada.${extension}`, { type })
}

export async function convertPhotoForSharing(file: File): Promise<File> {
  if (file.type === 'image/jpeg' || file.type === 'image/png') return file
  if (typeof createImageBitmap !== 'function') throw new Error('El navegador no puede convertir esta fotografía.')

  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar un formato compatible.')
    context.drawImage(image, 0, 0)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result)
        else reject(new Error('No se pudo convertir la fotografía.'))
      }, 'image/jpeg', 0.92)
    })
    return new File([blob], 'fachada.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
  } finally {
    image.close()
  }
}

export function isShareCancellation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}
