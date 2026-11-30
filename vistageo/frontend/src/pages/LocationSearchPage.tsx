import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../components/Button'
import { Input } from '../components/Input'
import { LocationPhoto, type LocationPhotoResource } from '../components/LocationPhoto'
import { ShareLocation } from '../components/ShareLocation'
import { Skeleton, SkeletonCard } from '../components/Skeleton'
import { UpdateLocation } from '../components/UpdateLocation'
import { googleMapsLink } from '../services/maps'
import { createRequestTimeout } from '../services/requestTimeout'
import type { Location, LocationRevision, LocationUpdateAudit } from '../types/api'

const PAGE_SIZE = 25
const DEBOUNCE_MS = 350
const REQUEST_TIMEOUT_MESSAGE = 'La solicitud tardó demasiado. Comprueba tu conexión e inténtalo de nuevo.'

function requestError(error: unknown, didTimeout: boolean, fallback: string): string {
  if (didTimeout) return REQUEST_TIMEOUT_MESSAGE
  return error instanceof Error ? error.message : fallback
}

function mapsLink(location: Location | null): string | null {
  if (!location) return null
  if (location.latitud !== null && location.longitud !== null) {
    return googleMapsLink(location.latitud, location.longitud)
  }
  if (!location.url_gps) return null
  try {
    const url = new URL(location.url_gps)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function Highlight({ value, query }: { value: string; query: string }) {
  const lowered = value.toLowerCase()
  const needle = query.toLowerCase()
  const index = lowered.indexOf(needle)
  if (index < 0 || lowered.length !== value.length || needle.length !== query.length) return <>{value}</>
  return <>{value.slice(0, index)}<mark className="rounded bg-amber-100 text-inherit">{value.slice(index, index + query.length)}</mark>{value.slice(index + query.length)}</>
}

function VisibleWhitespace({ value }: { value: string }) {
  if (!/\s/.test(value)) return null
  return <span className="mt-1 block break-all text-xs text-slate-600">Espacios visibles (␠): {JSON.stringify(value).replaceAll(' ', '␠')}</span>
}

export function LocationSearchPage() {
  const { hasPermission, user } = useAuth()
  const allowed = hasPermission('ubicaciones.consultar')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [retry, setRetry] = useState(0)
  const [results, setResults] = useState<Location[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Location | null>(null)
  const [history, setHistory] = useState<LocationUpdateAudit[]>([])
  const [revisionResult, setRevisionResult] = useState<{ id: number; revisionId: number; revision: LocationRevision | null; error: string } | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [historyMore, setHistoryMore] = useState(false)
  const [historyLoadingId, setHistoryLoadingId] = useState<number | null>(null)
  const [revisionLoadingKey, setRevisionLoadingKey] = useState<string | null>(null)
  const [photoVersion, setPhotoVersion] = useState<string | null>(null)
  const [photoRevision, setPhotoRevision] = useState(0)
  const [photoRetry, setPhotoRetry] = useState(0)
  const [photoResource, setPhotoResource] = useState<LocationPhotoResource>({ status: 'loading', blob: null })
  const controllerRef = useRef<AbortController | null>(null)
  const moreHistoryControllerRef = useRef<AbortController | null>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const detail = useRef<HTMLElement>(null)
  const selectedId = selected?.id
  const revisionId = selected?.revision_actual_id
  const revisionRequestKey = selectedId !== undefined && revisionId !== null && revisionId !== undefined
    ? `${selectedId}:${revisionId}`
    : null
  const historyLoading = selectedId !== undefined && historyLoadingId === selectedId

  useEffect(() => {
    if (!allowed || query.length === 0) return
    const controller = new AbortController()
    controllerRef.current = controller
    const timer = window.setTimeout(() => {
      const request = createRequestTimeout(controller.signal)
      const params = new URLSearchParams({
        kardex_contiene: query, limit: String(PAGE_SIZE + 1), offset: String(page * PAGE_SIZE),
      })
      request.run(apiRequest<Location[]>(`/ubicaciones?${params}`, { signal: request.signal, activity: page === 0 }))
        .then((items) => {
          if (request.signal.aborted) return
          setResults((previous) => page === 0 ? items.slice(0, PAGE_SIZE) : [...previous, ...items.slice(0, PAGE_SIZE)])
          setHasMore(items.length > PAGE_SIZE)
        })
        .catch((err: unknown) => {
          if (!controller.signal.aborted) setError(requestError(err, request.didTimeout(), 'No se pudo buscar el kardex.'))
        })
        .finally(() => {
          request.dispose()
          if (!controller.signal.aborted) setLoading(false)
        })
    }, page === 0 ? DEBOUNCE_MS : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [allowed, query, page, retry])

  useEffect(() => {
    const node = sentinel.current
    if (!node || !hasMore || loading || error || selected || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect()
        setLoading(true)
        setPage((previous) => previous + 1)
      }
    }, { rootMargin: '300px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading, error, selected, results])

  useEffect(() => {
    if (selectedId === undefined) return
    detail.current?.focus()
  }, [selectedId])

  useEffect(() => {
    if (selectedId === undefined) return
    const controller = new AbortController()
    const request = createRequestTimeout(controller.signal)
    request.run(apiRequest<LocationUpdateAudit[]>(`/ubicaciones/${selectedId}/actualizaciones?limit=26`, { signal: request.signal, activity: true }))
      .then((items) => {
        if (request.signal.aborted) return
        setHistory(items.slice(0, 25))
        setHistoryMore(items.length > 25)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setHistoryError(requestError(err, request.didTimeout(), 'No se pudo cargar el historial.'))
      })
      .finally(() => {
        request.dispose()
        if (!controller.signal.aborted) {
          setHistoryLoadingId((current) => current === selectedId ? null : current)
        }
      })
    return () => {
      controller.abort()
      request.dispose()
    }
  }, [selectedId, photoRevision])

  useEffect(() => () => moreHistoryControllerRef.current?.abort(), [])

  useEffect(() => {
    if (selectedId === undefined || revisionId === null || revisionId === undefined) return
    const controller = new AbortController()
    const request = createRequestTimeout(controller.signal)
    const requestKey = `${selectedId}:${revisionId}`
    setRevisionLoadingKey(requestKey)
    request.run(apiRequest<LocationRevision[]>(`/ubicaciones/${selectedId}/revisiones?revision_id=${revisionId}`, { signal: request.signal }))
      .then((items) => {
        if (!request.signal.aborted) setRevisionResult({ id: selectedId, revisionId, revision: items[0] ?? null, error: '' })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setRevisionResult({ id: selectedId, revisionId, revision: null, error: requestError(err, request.didTimeout(), 'No se pudo consultar la revisión.') })
        }
      })
      .finally(() => {
        request.dispose()
        if (!controller.signal.aborted) {
          setRevisionLoadingKey((current) => current === requestKey ? null : current)
        }
      })
    return () => {
      controller.abort()
      request.dispose()
    }
  }, [selectedId, revisionId])

  const refreshLocation = async (locationId: number) => {
    setPhotoVersion(null)
    setPhotoResource({ status: 'loading', blob: null })
    setHistoryLoadingId(locationId)
    setHistoryError('')
    setPhotoRevision((value) => value + 1)
    const controller = new AbortController()
    const request = createRequestTimeout(controller.signal)
    try {
      const current = await request.run(apiRequest<Location>(`/ubicaciones/${locationId}`, { signal: request.signal }))
      setSelected((previous) => previous?.id === locationId ? { ...current, registro_pendiente: previous.registro_pendiente } : previous)
    } catch (err) {
      setHistoryError(requestError(err, request.didTimeout(), 'No se pudo actualizar la ficha.'))
    } finally {
      request.dispose()
    }
  }

  const retryPhoto = () => {
    setPhotoVersion(null)
    setPhotoResource({ status: 'loading', blob: null })
    setPhotoRetry((value) => value + 1)
  }

  const moreHistory = async () => {
    if (!selected) return
    moreHistoryControllerRef.current?.abort()
    const controller = new AbortController()
    moreHistoryControllerRef.current = controller
    const request = createRequestTimeout(controller.signal)
    setHistoryLoadingId(selected.id)
    setHistoryError('')
    try {
      const rows = await request.run(apiRequest<LocationUpdateAudit[]>(
        `/ubicaciones/${selected.id}/actualizaciones?limit=26&offset=${history.length}`,
        { signal: request.signal },
      ))
      setHistory((previous) => [...previous, ...rows.slice(0, 25)])
      setHistoryMore(rows.length > 25)
    } catch (err) {
      if (!controller.signal.aborted) {
        setHistoryError(requestError(err, request.didTimeout(), 'No se pudo cargar el historial.'))
      }
    } finally {
      request.dispose()
      if (!controller.signal.aborted) {
        setHistoryLoadingId((current) => current === selected.id ? null : current)
      }
      if (moreHistoryControllerRef.current === controller) moreHistoryControllerRef.current = null
    }
  }

  if (!allowed) return <p>No tienes permiso para esta función.</p>
  const link = mapsLink(selected)
  const latestPhotoUpdate = history.find((item) => item.fachada)
  const registrationRevision = revisionResult && revisionResult.id === selectedId && revisionResult.revisionId === revisionId
    ? revisionResult.revision
    : null
  const revisionError = revisionResult && revisionResult.id === selectedId && revisionResult.revisionId === revisionId
    ? revisionResult.error
    : ''

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/" className="text-sm font-semibold text-blue-700">← Volver al panel</Link>
      <header className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-action-strong">Ubicación oficial</p>
        <h1 className="page-title">Consultar ubicación</h1>
      </header>
      <div className="surface-panel p-5">
        <Input label="Buscar por kardex" value={query} autoComplete="off" hint="Ingresa el kardex exacto para encontrar una ubicación específica o escribe una parte para ver las coincidencias." onChange={(event) => {
          const value = event.target.value
          controllerRef.current?.abort()
          setQuery(value)
          setPage(0)
          setResults([])
          setHasMore(false)
          setLoading(value.length > 0)
          setError('')
          setSelected(null)
        }} />
        <p className="mt-2 text-xs text-slate-600">Las mayúsculas y los espacios pueden distinguir kardex diferentes.</p>
      </div>
      {selected ? (
        <section ref={detail} tabIndex={-1} className="surface-panel space-y-4 p-5 outline-none">
          <button type="button" className="text-sm font-semibold text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => {
            moreHistoryControllerRef.current?.abort()
            setSelected(null)
          }}>← Volver a coincidencias</button>
          <div>
            <p className="text-xs font-medium text-slate-600">Kardex · Ubicación #{selected.id}</p>
            <h2 className="mt-1 break-all whitespace-pre-wrap text-xl font-medium text-slate-900">{selected.kardex}</h2>
            <VisibleWhitespace value={selected.kardex} />
            <p className="mt-2 text-sm text-slate-600">Registrado por: {selected.creado_por_nombre ?? 'Desconocido'}</p>
            <p className="text-sm text-slate-600">Fecha de registro: {selected.creado_en ? new Date(selected.creado_en).toLocaleString() : 'Desconocida'}</p>
          </div>
          {selected.registro_pendiente && <p role="status" className="alert alert-warning">Este registro está pendiente o requiere revisión. Contacta a un administrador si no tienes el borrador original.</p>}
          <LocationPhoto
            key={`${selected.id}-${photoRevision}-${photoRetry}`}
            locationId={selected.id}
            onVersion={setPhotoVersion}
            onResourceChange={setPhotoResource}
          />
            <ShareLocation
              key={`${selected.id}-${photoRevision}-${photoRetry}`}
              photo={photoResource}
              onRetryPhoto={retryPhoto}
              kardex={selected.kardex}
              operation={latestPhotoUpdate ? 'actualización' : 'registro'}
              technician={latestPhotoUpdate?.usuario ?? selected.creado_por_nombre}
              occurredAt={latestPhotoUpdate?.fecha ?? selected.creado_en}
              latitude={selected.latitud}
              longitude={selected.longitud}
              detailsReady={!historyLoading}
              successMessage="Fotografía y ubicación actuales listas para compartir."
            />
          {user && (hasPermission('ubicaciones.fotografia.editar') || hasPermission('ubicaciones.gps.editar')) && <UpdateLocation
            key={selected.id}
            userId={user.id}
            location={selected}
            photoVersion={photoVersion}
            canPhoto={hasPermission('ubicaciones.fotografia.editar')}
            canGps={hasPermission('ubicaciones.gps.editar')}
            onUpdated={() => void refreshLocation(selected.id)}
          />}
          {selected.latitud !== null ? <p className="text-sm text-slate-600">{selected.latitud}, {selected.longitud}</p> : <p className="text-sm text-slate-600">No hay coordenadas vigentes.</p>}
          <p className="text-sm text-slate-600">Origen de las coordenadas vigentes: {selected.metodo_coordenadas === 'GPS_DISPOSITIVO' ? 'GPS del dispositivo' : selected.metodo_coordenadas === 'ENLACE_COMPARTIDO' ? 'Enlace compartido' : 'Desconocido'}</p>
          <p className="text-sm text-slate-600">Precisión estimada: {selected.precision_metros === null ? 'No disponible' : `${selected.precision_metros} m`}</p>
          {selected.capturado_en && <p className="text-sm text-slate-600">Medición del dispositivo: {new Date(selected.capturado_en).toLocaleString()}</p>}
          {selected.url_gps && <p className="break-all text-sm text-slate-600">URL GPS: {selected.url_gps}</p>}
          {link && <><p className="break-all text-sm text-slate-600">Enlace: {link}</p><a className="inline-flex min-h-12 items-center rounded-lg bg-action-strong px-4 py-3 font-semibold text-white transition-colors hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action" href={link} target="_blank" rel="noopener noreferrer">Abrir ubicación</a></>}
          <section className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="font-semibold">Historial de actualizaciones</h3>
            {revisionError && <p role="alert" className="alert alert-error">{revisionError}</p>}
            {revisionRequestKey !== null && revisionLoadingKey === revisionRequestKey && <div role="status" aria-label="Cargando revisión histórica"><Skeleton className="h-16 w-full rounded-xl" /></div>}
            {registrationRevision && <div className="surface-inset p-3 text-sm">
              <p className="font-semibold">Revisión histórica vinculada</p>
              <p>Origen: {registrationRevision.metodo_coordenadas === 'GPS_DISPOSITIVO' ? 'GPS del dispositivo' : registrationRevision.metodo_coordenadas === 'ENLACE_COMPARTIDO' ? 'Enlace compartido' : 'Desconocido'}</p>
              <p>{registrationRevision.latitud ?? '—'}, {registrationRevision.longitud ?? '—'} · {new Date(registrationRevision.registrado_en).toLocaleString()}</p>
              <p>Precisión estimada: {registrationRevision.precision_metros === null ? 'No disponible' : `${registrationRevision.precision_metros} m`}</p>
              {registrationRevision.url_gps && <p className="break-all">Enlace original: {registrationRevision.url_gps}</p>}
            </div>}
            {historyError && <p role="alert" className="alert alert-error">{historyError}</p>}
            {historyLoading && history.length === 0 && !historyError && <div role="status" aria-label="Cargando historial"><SkeletonCard rows={3} /></div>}
            {!historyLoading && history.length === 0 && !historyError && <p className="text-sm text-slate-600">Aún no hay actualizaciones registradas.</p>}
            <ul className="space-y-2">{history.map((item) =>             <li key={item.id} className="surface-inset p-3 text-sm">
              <p className="font-semibold">{item.motivo}</p>
              <p>{item.usuario} · {new Date(item.fecha).toLocaleString()}</p>
              <p>{[item.fachada && 'Fachada', item.gps && 'GPS'].filter(Boolean).join(' y ')}</p>
              {item.gps && <p>{item.latitud ?? '—'}, {item.longitud ?? '—'} · Precisión estimada: {item.precision_metros === null ? 'No disponible' : `${item.precision_metros} m`}</p>}
              {item.capturado_en && <p>Medición del dispositivo: {new Date(item.capturado_en).toLocaleString()}</p>}
              {item.observacion && <p className="whitespace-pre-wrap">{item.observacion}</p>}
            </li>)}</ul>
            {historyMore && <Button type="button" variant="secondary" disabled={historyLoading} onClick={() => void moreHistory()}>Ver más</Button>}
          </section>
        </section>
      ) : query.length > 0 && (
        <section aria-label="Coincidencias de kardex" className="space-y-3">
          {results.length > 0 && <p className="text-sm font-semibold text-slate-600">Coincidencias {hasMore ? 'encontradas hasta ahora' : 'encontradas'}: {results.length}</p>}
          {loading && results.length === 0 && !error && <div role="status" aria-label="Buscando coincidencias" className="space-y-2">
            {Array.from({ length: 3 }, (_, index) => <SkeletonCard key={index} rows={2} />)}
          </div>}
          <ul className="space-y-2">
            {results.map((location) => (
              <li key={location.id}>
                <button type="button" onClick={() => {
                  moreHistoryControllerRef.current?.abort()
                  setHistory([])
                  setHistoryError('')
                  setHistoryLoadingId(location.id)
                  setPhotoVersion(null)
                  setPhotoResource({ status: 'loading', blob: null })
                  setSelected(location)
                }} className="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                  <span className="min-w-0 flex-1">
                    <span className="block break-all whitespace-pre-wrap font-medium text-slate-900"><Highlight value={location.kardex} query={query} /></span>
                    <VisibleWhitespace value={location.kardex} />
                    <span className="mt-1 block text-sm text-slate-600">Registrado por: {location.creado_por_nombre ?? 'Desconocido'}</span>
                    {location.registro_pendiente && <span className="mt-1 block text-xs font-semibold text-amber-800">Registro pendiente o requiere revisión</span>}
                    <span className="mt-1 block text-xs text-slate-500">Ubicación #{location.id} · {location.latitud === null && !location.url_gps ? 'Sin coordenadas' : 'Con ubicación'}</span>
                  </span>
                  <span aria-hidden="true" className="text-xl text-blue-700">›</span>
                </button>
              </li>
            ))}
          </ul>
          {loading && results.length > 0 && <div role="status" aria-label="Cargando más coincidencias"><Skeleton className="h-16 w-full rounded-xl" /></div>}
          {error && <div role="alert" className="alert alert-error"><p>{error}</p><Button type="button" variant="secondary" className="mt-2" onClick={() => { setError(''); setLoading(true); setRetry((value) => value + 1) }}>Reintentar</Button></div>}
          {!loading && !error && results.length === 0 && <p className="empty-state">No se encontraron coincidencias para este kardex.</p>}
          {hasMore && !error && <div ref={sentinel} aria-hidden="true" />}
          {hasMore && !loading && !error && typeof IntersectionObserver === 'undefined' && <Button type="button" variant="secondary" onClick={() => { setLoading(true); setPage((value) => value + 1) }}>Cargar más coincidencias</Button>}
        </section>
      )}
    </div>
  )
}
