import { useEffect, useState } from 'react'
import { Download, Share2, Copy } from 'lucide-react'
import { apiPhoto } from '../api/client'
import { buildLocationShareMessage, isShareCancellation, prepareLocationShareFile, type LocationShareDetails } from '../services/locationShare'
import { notifications } from '../services/notifications'
import { createRequestTimeout } from '../services/requestTimeout'
import { Button } from './Button'

type Props = LocationShareDetails & {
  locationId: number
  detailsReady?: boolean
  successMessage?: string
}

export function ShareLocation({
  locationId, detailsReady = true, successMessage = 'Operación guardada correctamente.', ...details
}: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const message = buildLocationShareMessage(details)

  useEffect(() => {
    const controller = new AbortController()
    const request = createRequestTimeout(controller.signal)
    request.run(apiPhoto(`/ubicaciones/${locationId}/fotografia`, request.signal))
      .then(({ blob }) => {
        if (request.signal.aborted) return
        const prepared = prepareLocationShareFile(blob, details.kardex)
        setFile(prepared)
        setFallback(!navigator.share || !navigator.canShare?.({ files: [prepared] }))
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setLoadError(true)
        notifications.warning(request.didTimeout()
          ? 'La foto está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.'
          : 'No se pudo preparar la foto. Puedes reintentar.')
      })
      .finally(() => {
        request.dispose()
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
      request.dispose()
    }
  }, [attempt, details.kardex, locationId])

  const share = async () => {
    if (!file) return
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      setFallback(true)
      notifications.info('Este navegador no permite compartir archivos directamente. Usa las opciones de descarga y copia.')
      return
    }
    try {
      await navigator.share({ files: [file], title: 'Geo Vista', text: message })
      notifications.info('Se abrió el selector para compartir. Confirma el envío en la aplicación elegida.')
    } catch (error) {
      if (isShareCancellation(error)) {
        notifications.info('Compartir cancelado. La operación sigue guardada.')
      } else {
        setFallback(true)
        notifications.warning('No se pudo completar el envío. Puedes descargar la foto o copiar el mensaje.')
      }
    }
  }

  const download = () => {
    if (!file) return
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notifications.success('Descarga de la foto WEBP iniciada.')
  }

  const copyMessage = async () => {
    if (!navigator.clipboard?.writeText) {
      notifications.info('Selecciona el mensaje y elige Copiar; incluye el enlace de Google Maps.')
      return
    }
    try {
      await navigator.clipboard.writeText(message)
      notifications.success('Mensaje con ubicación copiado.')
    } catch {
      notifications.info('No se pudo copiar automáticamente. Selecciona el mensaje y elige Copiar.')
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4" aria-label="Compartir operación">
      <p className="text-sm font-semibold text-slate-800">{successMessage}</p>
      <Button type="button" disabled={loading || loadError || !file || !detailsReady} onClick={() => void share()}>
        <Share2 size={18} />
        {loadError ? 'Foto no disponible' : loading ? 'Preparando foto WEBP...' : !detailsReady ? 'Cargando datos...' : 'Compartir foto y ubicación'}
      </Button>
      {loadError ? <>
          <p role="alert" className="text-sm text-slate-700">La operación se guardó correctamente. No se pudo cargar la foto para compartir.</p>
          <Button type="button" variant="secondary" onClick={() => {
            setLoading(true)
            setLoadError(false)
            setFile(null)
            setFallback(false)
            setAttempt((value) => value + 1)
          }}>Reintentar preparación</Button>
        </> : fallback && file && detailsReady && <>
          <p className="text-sm text-slate-700">Este navegador no admite compartir archivos directamente. Descarga la foto y copia el mensaje para enviarlos juntos.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={download}><Download size={18} /> Descargar foto WEBP</Button>
            <Button type="button" variant="secondary" onClick={() => void copyMessage()}><Copy size={18} /> Copiar mensaje</Button>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            Mensaje completo · mantén pulsado para seleccionar y copiar
            <textarea
              className="mt-1 block min-h-32 w-full rounded-lg border border-border bg-white p-3 text-sm"
              readOnly
              value={message}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Mensaje completo con ubicación GPS"
            />
          </label>
        </>}
    </section>
  )
}
