import { useEffect, useState } from 'react'
import { apiPhoto } from '../api/client'
import { createRequestTimeout } from '../services/requestTimeout'
import { Button } from './Button'
import { SkeletonImage } from './Skeleton'

export function LocationPhoto({ locationId, thumbnail = false, onVersion }: { locationId: number; thumbnail?: boolean; onVersion?: (version: string | null) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('Cargando fotografía...')
  const [canRetry, setCanRetry] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const request = createRequestTimeout(controller.signal)
    let objectUrl: string | null = null
    setUrl(null)
    setLoading(true)
    setCanRetry(false)
    setMessage('Cargando fotografía...')
    request.run(apiPhoto(`/ubicaciones/${locationId}/fotografia`, request.signal))
      .then(({ blob, version }) => {
        if (request.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
        onVersion?.(version)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if (err instanceof Error && 'status' in err && err.status === 404) {
          setMessage('Esta ubicación no tiene fotografía.')
        } else if (request.didTimeout()) {
          setMessage('La fotografía está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.')
          setCanRetry(true)
        } else {
          setMessage(err instanceof Error ? err.message : 'No se pudo cargar la fotografía.')
          setCanRetry(true)
        }
      })
      .finally(() => {
        request.dispose()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
      request.dispose()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [locationId, onVersion, retry])

  return url
    ? <img src={url} alt="Fachada del contrato seleccionado" className={thumbnail ? 'h-20 w-20 rounded-xl object-cover' : 'max-h-96 rounded-xl object-contain'} />
    : loading
      ? <SkeletonImage className={thumbnail ? 'h-20 w-20 rounded-xl' : 'h-64 max-h-96 max-w-2xl rounded-xl'} aspectRatio={thumbnail ? '1 / 1' : '4 / 3'} />
      : <div className={thumbnail
        ? 'flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl bg-slate-50 p-1 text-center text-xs text-slate-500'
        : 'flex h-64 max-h-96 max-w-2xl flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600'}>
        <span>{message}</span>
        {canRetry && <Button type="button" variant="secondary" className="min-h-8 px-2 py-1 text-xs" onClick={() => {
          onVersion?.(null)
          setLoading(true)
          setCanRetry(false)
          setRetry((value) => value + 1)
        }}>Reintentar foto</Button>}
      </div>
}
