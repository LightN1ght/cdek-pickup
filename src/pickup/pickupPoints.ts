import type { PickupPoint } from './types.ts'

function normalizeSearchText(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function searchPickupPoints(points: readonly PickupPoint[], query: string): PickupPoint[] {
  const normalizedQuery = normalizeSearchText(query)

  return points.filter(
    ({ availableForPickup, city, address, code }) =>
      availableForPickup &&
      [city, address, code].some((field) => normalizeSearchText(field).includes(normalizedQuery)),
  )
}

export function confirmPickupPoint(
  points: readonly PickupPoint[],
  code: string,
): PickupPoint | undefined {
  return points.find((point) => point.code === code && point.availableForPickup)
}
