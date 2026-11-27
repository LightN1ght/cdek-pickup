import { describe, expect, it } from 'vitest'
import { confirmPickupPoint, searchPickupPoints } from './pickupPoints.ts'
import type { PickupPoint } from './types.ts'

const availablePoint: PickupPoint = {
  code: 'TEST-101',
  city: 'Учебный Город',
  address: 'ул.  Примерная, 7',
  availableForPickup: true,
}

const unavailablePoint: PickupPoint = {
  code: 'TEST-102',
  city: 'Учебный Город',
  address: 'ул. Запасная, 9',
  availableForPickup: false,
}

const otherPoint: PickupPoint = {
  code: 'TEST-203',
  city: 'Макетный',
  address: 'проспект Образцовый, 5',
  availableForPickup: true,
}

const points: readonly PickupPoint[] = [availablePoint, unavailablePoint, otherPoint]

describe('searchPickupPoints', () => {
  it('returns only the available point for a matching city', () => {
    const results = searchPickupPoints(points, 'Учебный Город')

    expect(results.map(({ code }) => code)).toEqual(['TEST-101'])
  })

  it.each([
    { field: 'city', query: 'Учебный', point: availablePoint },
    { field: 'address', query: 'Образцовый', point: otherPoint },
    { field: 'code', query: 'st-203', point: otherPoint },
  ])('matches part of the $field', ({ query, point }) => {
    expect(searchPickupPoints(points, query)).toEqual([point])
  })

  it('ignores case and extra whitespace while returning the original record', () => {
    expect(searchPickupPoints(points, '  УЛ.\t   ПРИМЕРНАЯ  ')).toEqual([availablePoint])
  })

  it.each(['Запасная', 'TEST-102'])('filters unavailable matches for %j', (query) => {
    expect(searchPickupPoints(points, query)).toEqual([])
  })

  it('returns an empty list for an address outside the registry', () => {
    expect(searchPickupPoints(points, 'ул. Несуществующая, 1')).toEqual([])
  })

  it.each(['', ' \t\n '])('lists all available points for a blank query %j', (query) => {
    expect(searchPickupPoints(points, query)).toEqual([availablePoint, otherPoint])
  })
})

describe('confirmPickupPoint', () => {
  it('returns the registry record for an exact available code', () => {
    expect(confirmPickupPoint(points, 'TEST-101')).toBe(availablePoint)
  })

  it.each(['TEST-999', 'TEST-102', 'test-101', ' TEST-101 ', 'TEST-10'])(
    'rejects code %j',
    (code) => {
      expect(confirmPickupPoint(points, code)).toBeUndefined()
    },
  )
})
