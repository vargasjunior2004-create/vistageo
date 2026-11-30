import { useEffect, useMemo, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { notifications } from '../services/notifications'
import { convertPhotoForSharing, isShareCancellation, prepareLocationPhotoFile } from '../services/photoShare'
import { Button } from './Button'
import type { LocationPhotoResource } from './LocationPhoto'

type Props = {
  photo: LocationPhotoResource
  onRetryPhoto: () => void
}

function canShareFile(file: File): boolean {
  if (!navigator.canShare) return false
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function SharePhoto({ photo, onRetryPhoto }: Props) {
  const [fallbackFile, setFallbackFile] = useState<File | null>(null)
  const [converted, setConverted] = useState<{ source: File; file: File } | null>(null)
  const [conversionErrorFile, setConversionErrorFile] = useState<File | null>(null)
  const { file, preparationError } = useMemo(() => {
    if (photo.status !== 'ready') return { file: null, preparationError: false }
    try {
      return { file: prepareLocationPhotoFile(photo.blob), preparationError: false }
    } catch {
      return { file: null, preparationError: true }
    }
  }, [photo])
  const loading = photo.status === 'loading'
  const loadError = photo.status === 'error' || preparationError
  const hasWebShare = typeof navigator.share === 'function'
  const directShareSupported = !!file && hasWebShare && canShareFile(file)

  useEffect(() => {
    if (!file || !hasWebShare || directShareSupported) {
      return
    }
    let active = true
    void convertPhotoForSharing(file).then((compatibleFile) => {
      if (active) setConverted({ source: file, file: compatibleFile })
    }).catch(() => {
      if (active) setConversionErrorFile(file)
    })
    return () => { active = false }
  }, [file, directShareSupported, hasWebShare])

  const conversionError = !!file && conversionErrorFile === file
  const convertedFile = !!file && converted?.source === file ? converted.file : null
  const shareFile = directShareSupported
    ? file
    : convertedFile && canShareFile(convertedFile) ? convertedFile : null
  const downloadFile = file && (fallbackFile === file || !hasWebShare || conversionError
    || (!!convertedFile && !canShareFile(convertedFile))) ? file : null

  const share = async () => {
    if (!file) return
    if (!hasWebShare || !shareFile) {
      setFallbackFile(file)
      notifications.info('No se pudo compartir la fotografía en este navegador. Puedes descargarla.')
      return
    }
    try {
      await navigator.share({ files: [shareFile] })
      notifications.info('Se abrió el selector para compartir la fotografía.')
    } catch (error) {
      if (isShareCancellation(error)) {
        notifications.info('Compartir cancelado.')
      } else {
        setFallbackFile(file)
        notifications.warning('No se pudo compartir la fotografía. Puedes descargarla.')
      }
    }
  }

  const download = () => {
    if (!downloadFile) return
    const url = URL.createObjectURL(downloadFile)
    const link = document.createElement('a')
    link.href = url
    link.download = downloadFile.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notifications.success('Descarga de la fotografía iniciada.')
  }

  return (
    <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4" aria-label="Compartir fotografía">
      <Button type="button" disabled={loading || loadError || !file || (hasWebShare && !shareFile)} onClick={() => void share()}>
        <Share2 size={18} />
        {loadError ? 'Foto no disponible' : loading ? 'Preparando fotografía...' : conversionError ? 'No se pudo preparar para compartir' : 'Compartir fotografía'}
      </Button>
      {loadError && <>
        <p role="alert" className="text-sm text-slate-700">
          {photo.status === 'error' ? photo.message : 'No se pudo preparar la fotografía.'}
        </p>
        {((photo.status === 'error' && photo.canRetry) || preparationError) && <Button type="button" variant="secondary" onClick={onRetryPhoto}>Reintentar fotografía</Button>}
      </>}
      {hasWebShare && !directShareSupported && file && !convertedFile && !conversionError && <p role="status" className="text-sm text-slate-700">Preparando un formato compatible para compartir…</p>}
      {downloadFile && <Button type="button" variant="secondary" onClick={download}><Download size={18} /> Descargar fotografía</Button>}
    </section>
  )
}
