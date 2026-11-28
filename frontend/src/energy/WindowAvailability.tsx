import { useEffect, useRef, useState } from 'react'
import { readAvailability } from '../reservations/reservationApi'
import type { BusyPeriod, Charger } from '../reservations/reservationApi'

export type ChargerListProps = {
  chargers: Charger[]
  chargerStatus: 'loading' | 'error' | 'success'
  retryChargerList: () => void
}

const availabilityLabels = {
  free: 'Wolna w tym oknie',
  busy: 'Zajęta w tym oknie',
  error: 'Nie udało się sprawdzić',
}

type AvailabilityResult = { charger: Charger; status: keyof typeof availabilityLabels }
type CheckState =
  | { status: 'idle' | 'loading' }
  | { status: 'done'; results: AvailabilityResult[] }

export default function WindowAvailability({
  chargers, chargerStatus, retryChargerList, window,
}: ChargerListProps & { window: BusyPeriod }) {
  const [check, setCheck] = useState<CheckState>({ status: 'idle' })
  const activeRequest = useRef<AbortController | null>(null)

  // A new search unmounts this result, even when it returns the same interval.
  useEffect(() => () => activeRequest.current?.abort(), [])

  async function checkChargers() {
    if (activeRequest.current || chargerStatus !== 'success' || chargers.length === 0) return

    const request = new AbortController()
    activeRequest.current = request
    setCheck({ status: 'loading' })
    const results = await Promise.all(chargers.map(async (charger): Promise<AvailabilityResult> => {
      try {
        const periods = await readAvailability(charger.id, window.start, window.end, request.signal)
        if (!Array.isArray(periods)) return { charger, status: 'error' }
        return { charger, status: periods.length === 0 ? 'free' : 'busy' }
      } catch {
        return { charger, status: 'error' }
      }
    }))
    if (!request.signal.aborted) {
      activeRequest.current = null
      setCheck({ status: 'done', results })
    }
  }

  const checked = check.status === 'done' ? check.results.filter(({ status }) => status !== 'error') : []
  const allCheckedBusy = checked.length > 0 && checked.every(({ status }) => status === 'busy')

  return (
    <div className="window-availability">
      <button type="button" className="secondary-button" onClick={() => void checkChargers()}
        disabled={chargerStatus !== 'success' || chargers.length === 0} aria-disabled={check.status === 'loading'}>
        Sprawdź dostępne ładowarki
      </button>
      <p className="window-availability-note">Zajętość może się zmienić przed zapisaniem rezerwacji.</p>
      <div role="status">
        {chargerStatus === 'loading' && <p>Pobieranie listy ładowarek…</p>}
        {chargerStatus === 'success' && chargers.length === 0 && <p>Brak ładowarek do sprawdzenia.</p>}
        {check.status === 'loading' && <p>Sprawdzanie dostępności ładowarek…</p>}
        {check.status === 'done' && (
          <>
            {allCheckedBusy && <p>Wszystkie sprawdzone ładowarki są zajęte w tym oknie.</p>}
            {checked.length < check.results.length
              ? <p>Udało się sprawdzić {checked.length} z {check.results.length} ładowarek.</p>
              : !allCheckedBusy && <p>Sprawdzono dostępność ładowarek.</p>}
          </>
        )}
      </div>
      {chargerStatus === 'error' && (
        <>
          <p role="alert">Nie udało się pobrać listy ładowarek.</p>
          <button type="button" className="secondary-button" onClick={retryChargerList}>Ponów odczyt listy ładowarek</button>
        </>
      )}
      {check.status === 'done' && (
        <ul className="window-availability-list" aria-label="Dostępność ładowarek w rekomendowanym oknie">
          {check.results.map(({ charger, status }) => (
            <li key={charger.id}>
              <strong>{charger.name}</strong>
              <span className="availability-location">{charger.location}</span>
              <span className={`availability-badge availability-${status}`}>{availabilityLabels[status]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
