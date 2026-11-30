import { useEffect, useRef, useState } from 'react'
import { getLocationPhoto } from '../services/locationPhotos'
import { Button } from './Button'
import { SkeletonImage } from './Skeleton'

export type LocationPhotoResource =
  | { status: 'loading'; blob: null }
  | { status: 'ready'; blob: Blob }
  | { status: 'error'; blob: null; message: string; canRetry: boolean }

export function LocationPhoto({
  locationId,
  thumbnail = false,
  onVersion,
  onResourceChange,
}: {
  locationId: number
  thumbnail?: boolean
  onVersion?: (version: string | null) => void
  onResourceChange?: (resource: LocationPhotoResource) => void
}) {
  const [retry, setRetry] = useState(0)
  const [display, setDisplay] = useState<{
    key: string
    status: 'loading' | 'ready' | 'error'
    url: string | null
    message: string
    canRetry: boolean
  } | null>(null)
  const callbacks = useRef({ onVersion, onResourceChange })
  const requestKey = `${locationId}:${retry}`
  const current = display?.key === requestKey
    ? display
    : { key: requestKey, status: 'loading' as const, url: null, message: 'Cargando fotografía...', canRetry: false }

  useEffect(() => {
    callbacks.current = { onVersion, onResourceChange }
  }, [onVersion, onResourceChange])

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    getLocationPhoto(locationId, controller.signal)
      .then(({ blob, version }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setDisplay({ key: requestKey, status: 'ready', url: objectUrl, message: '', canRetry: false })
        callbacks.current.onVersion?.(version)
        callbacks.current.onResourceChange?.({ status: 'ready', blob })
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        if (err instanceof Error && 'status' in err && err.status === 404) {
          const message = 'Esta ubicación no tiene fotografía.'
          setDisplay({ key: requestKey, status: 'error', url: null, message, canRetry: false })
          callbacks.current.onResourceChange?.({ status: 'error', blob: null, message: 'Esta ubicación no tiene fotografía.', canRetry: false })
        } else if (err instanceof Error && err.name === 'TimeoutError') {
          const message = 'La fotografía está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.'
          setDisplay({ key: requestKey, status: 'error', url: null, message, canRetry: true })
          callbacks.current.onResourceChange?.({ status: 'error', blob: null, message, canRetry: true })
        } else {
          const message = err instanceof Error ? err.message : 'No se pudo cargar la fotografía.'
          setDisplay({ key: requestKey, status: 'error', url: null, message, canRetry: true })
          callbacks.current.onResourceChange?.({ status: 'error', blob: null, message, canRetry: true })
        }
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [locationId, requestKey])

  return current.status === 'ready' && current.url
    ? <img src={current.url} alt="Fachada del contrato seleccionado" className={thumbnail ? 'h-20 w-20 rounded-xl object-cover' : 'max-h-96 rounded-xl object-contain'} />
    : current.status === 'loading'
      ? <SkeletonImage className={thumbnail ? 'h-20 w-20 rounded-xl' : 'h-64 max-h-96 max-w-2xl rounded-xl'} aspectRatio={thumbnail ? '1 / 1' : '4 / 3'} />
      : <div className={thumbnail
        ? 'flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl bg-slate-50 p-1 text-center text-xs text-slate-500'
        : 'flex h-64 max-h-96 max-w-2xl flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600'}>
        <span>{current.message}</span>
        {current.canRetry && <Button type="button" variant="secondary" className="min-h-8 px-2 py-1 text-xs" onClick={() => {
          callbacks.current.onVersion?.(null)
          callbacks.current.onResourceChange?.({ status: 'loading', blob: null })
          setRetry((value) => value + 1)
        }}>Reintentar foto</Button>}
      </div>
}
