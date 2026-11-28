import type { PickupPoint, Registry } from './types.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function parsePoint(value: unknown): PickupPoint {
  if (!isRecord(value)) {
    throw new Error('Invalid pickup point')
  }

  const { code, city, address, availableForPickup } = value
  if (
    !isNonEmptyText(code) ||
    !isNonEmptyText(city) ||
    !isNonEmptyText(address) ||
    typeof availableForPickup !== 'boolean'
  ) {
    throw new Error('Invalid pickup point fields')
  }

  return { code, city, address, availableForPickup }
}

function parseRegistry(value: unknown): Registry {
  if (!isRecord(value)) {
    throw new Error('Invalid pickup registry')
  }

  const { checkedOn, isSynthetic = false, points: entries, demoParcelWeightKg } = value
  if (!isCalendarDate(checkedOn) || typeof isSynthetic !== 'boolean' || !Array.isArray(entries)) {
    throw new Error('Invalid pickup registry fields')
  }
  if (
    demoParcelWeightKg !== undefined &&
    (typeof demoParcelWeightKg !== 'number' || !Number.isFinite(demoParcelWeightKg) || demoParcelWeightKg <= 0)
  ) {
    throw new Error('Invalid demo parcel weight')
  }

  const points = entries.map(parsePoint)
  if (new Set(points.map(({ code }) => code)).size !== points.length) {
    throw new Error('Duplicate pickup point code')
  }

  return {
    points,
    checkedOn,
    isSynthetic,
    ...(demoParcelWeightKg === undefined ? {} : { demoParcelWeightKg }),
  }
}

export async function loadRegistry(signal?: AbortSignal): Promise<Registry> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/pickup-points.json`, {
    signal,
    cache: 'no-cache',
  })

  if (!response.ok) {
    throw new Error(`Registry request failed (HTTP ${response.status})`)
  }

  const payload: unknown = await response.json()
  return parseRegistry(payload)
}
