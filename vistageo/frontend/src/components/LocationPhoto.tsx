import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { apiPhoto } from '../api/client'
import { notifications } from '../services/notifications'
import { prepareLocationPhotoDownload } from '../services/locationPhotoDownload'
import { Button } from './Button'
import { SkeletonImage } from './Skeleton'

export function LocationPhoto({
  locationId,
  thumbnail = false,
  onVersion,
  downloadKardex,
}: {
  locationId: number
  thumbnail?: boolean
  onVersion?: (locationId: number, version: string | null, exists: boolean | null) => void
  downloadKardex?: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('Cargando fotografía...')

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    setUrl(null)
    setBlob(null)
    setLoading(true)
    setMessage('Cargando fotografía...')
    apiPhoto(`/ubicaciones/${locationId}/fotografia`, controller.signal)
      .then(({ blob, version }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
        setBlob(blob)
        onVersion?.(locationId, version, true)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if (err instanceof Error && 'status' in err && err.status === 404) {
          onVersion?.(locationId, null, false)
          setMessage('Esta ubicación no tiene fotografía.')
        } else {
          onVersion?.(locationId, null, null)
          setMessage(err instanceof Error ? err.message : 'No se pudo cargar la fotografía.')
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [locationId, onVersion])

  const downloadPhoto = () => {
    if (!blob || !downloadKardex) return
    let objectUrl: string | null = null
    let anchor: HTMLAnchorElement | null = null
    try {
      const download = prepareLocationPhotoDownload(blob, downloadKardex)
      objectUrl = URL.createObjectURL(download.blob)
      anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = download.fileName
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      anchor.click()
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      notifications.error('No se pudo descargar la fotografía. Inténtalo nuevamente.')
      return
    } finally {
      anchor?.remove()
    }
    if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    notifications.success('Descarga de la fotografía iniciada.')
  }

  return url
    ? <div className={downloadKardex && !thumbnail ? 'space-y-2' : undefined}>
      <img src={url} alt="Fachada del contrato seleccionado" className={thumbnail ? 'h-20 w-20 rounded-xl object-cover' : 'max-h-96 rounded-xl object-contain'} />
      {downloadKardex && !thumbnail && <Button type="button" variant="secondary" onClick={downloadPhoto}>
        <Download size={18} />
        Descargar fotografía
      </Button>}
    </div>
    : loading
      ? <SkeletonImage className={thumbnail ? 'h-20 w-20 rounded-xl' : 'h-64 max-h-96 max-w-2xl rounded-xl'} aspectRatio={thumbnail ? '1 / 1' : '4 / 3'} />
      : <span className={thumbnail ? 'block w-20 text-xs text-slate-500' : 'block text-sm text-slate-500'}>{message}</span>
}
