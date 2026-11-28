import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { confirmPickupPoint, searchPickupPoints } from './pickup/pickupPoints.ts'
import { loadRegistry } from './pickup/registry.ts'
import type { PickupPoint, Registry } from './pickup/types.ts'

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; registry: Registry }

export default function App() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [confirmedPoint, setConfirmedPoint] = useState<PickupPoint>()

  useEffect(() => {
    const controller = new AbortController()

    void loadRegistry(controller.signal).then(
      (registry) => {
        if (!controller.signal.aborted) {
          setLoadState({ status: 'ready', registry })
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setLoadState({ status: 'error' })
        }
      },
    )

    return () => controller.abort()
  }, [attempt])

  const registry = loadState.status === 'ready' ? loadState.registry : undefined
  const results = registry ? searchPickupPoints(registry.points, query) : []

  function retryLoading() {
    setLoadState({ status: 'loading' })
    setAttempt((previousAttempt) => previousAttempt + 1)
  }

  function changeQuery(value: string) {
    setQuery(value)
    setSelectedCode(null)
    setConfirmedPoint(undefined)
  }

  function selectPoint(code: string) {
    setSelectedCode(code)
    setConfirmedPoint(undefined)
  }

  function confirmSelection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (registry && selectedCode !== null) {
      setConfirmedPoint(confirmPickupPoint(registry.points, selectedCode))
    }
  }

  return (
    <main className="pickup-page">
      <header className="page-header">
        <h1>Выбор пункта выдачи СДЭК</h1>
        {registry && (
          <p className="registry-date">
            {registry.isSynthetic && <span className="registry-note">Тестовые данные</span>}
            <span>
              {registry.isSynthetic ? 'Дата примера ' : 'Дата проверки данных '}
              <time dateTime={registry.checkedOn}>
                {registry.checkedOn.split('-').reverse().join('.')}
              </time>
            </span>
            {registry.demoParcelWeightKg !== undefined && (
              <span>Демо для посылки весом {registry.demoParcelWeightKg} кг</span>
            )}
          </p>
        )}
      </header>

      {loadState.status === 'loading' && (
        <p className="pickup-panel load-status" role="status">
          Загружаем реестр пунктов выдачи…
        </p>
      )}

      {loadState.status === 'error' && (
        <div className="pickup-panel load-error">
          <p role="alert">Не удалось загрузить реестр пунктов выдачи</p>
          <button className="action-button" type="button" onClick={retryLoading}>
            Повторить
          </button>
        </div>
      )}

      {registry && (
        <form className="pickup-panel pickup-form" onSubmit={confirmSelection}>
          <div className="search-field">
            <label htmlFor="pickup-search">Город, адрес или код ПВЗ</label>
            <input
              id="pickup-search"
              type="search"
              value={query}
              onChange={(event) => changeQuery(event.target.value)}
              autoComplete="off"
            />
          </div>

          <fieldset className="pickup-results">
            <legend>Доступные пункты выдачи</legend>
            <p className={results.length > 0 ? 'visually-hidden' : 'empty-message'} role="status">
              {results.length > 0
                ? `Найдено пунктов выдачи: ${results.length}`
                : 'Пункты выдачи не найдены'}
            </p>
            {results.length > 0 && (
              <div className="pickup-options">
                {results.map((point) => (
                  <label className="pickup-option" key={point.code}>
                    <input
                      type="radio"
                      name="pickup-point"
                      value={point.code}
                      checked={selectedCode === point.code}
                      onChange={() => selectPoint(point.code)}
                    />
                    <span className="pickup-option-details">
                      <span className="pickup-address">{point.address}</span>
                      <span className="pickup-city">{point.city}</span>
                    </span>
                    <span className="pickup-code">{point.code}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <div className="pickup-actions">
            <button className="action-button" type="submit" disabled={selectedCode === null}>
              Подтвердить выбор
            </button>
          </div>

          <div className="confirmation-status" role="status">
            {confirmedPoint && (
              <div className="pickup-confirmation">
                <div className="confirmation-address">
                  <p className="confirmation-title">Пункт выдачи подтверждён</p>
                  <p>{confirmedPoint.address}</p>
                </div>
                <dl className="confirmation-code">
                  <dt>Код ПВЗ</dt>
                  <dd>{confirmedPoint.code}</dd>
                </dl>
              </div>
            )}
          </div>
        </form>
      )}
    </main>
  )
}
