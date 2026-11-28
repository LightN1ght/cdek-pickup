import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import publishedRegistry from '../../public/data/pickup-points.json?raw'
import { confirmPickupPoint, searchPickupPoints } from './pickupPoints.ts'
import { loadRegistry } from './registry.ts'

const point = {
  code: 'TEST-101',
  city: 'Учебный город',
  address: 'ул. Примерная, 7',
  availableForPickup: false,
}

const registryFile = {
  checkedOn: '2024-02-29',
  isSynthetic: true,
  hasDemoAvailability: false,
  points: [point],
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => vi.unstubAllGlobals())

describe('loadRegistry', () => {
  it('uses the configured base path and forwards the cancellation signal', async () => {
    fetchMock.mockResolvedValue(Response.json(registryFile))
    const controller = new AbortController()

    await expect(loadRegistry(controller.signal)).resolves.toEqual(registryFile)
    expect(fetchMock).toHaveBeenCalledWith(
      `${import.meta.env.BASE_URL}data/pickup-points.json`,
      expect.objectContaining({ signal: controller.signal }),
    )
  })

  it('accepts a minimal empty registry', async () => {
    fetchMock.mockResolvedValue(Response.json({ checkedOn: '2026-11-27', points: [] }))

    await expect(loadRegistry()).resolves.toEqual({
      checkedOn: '2026-11-27',
      points: [],
      isSynthetic: false,
      hasDemoAvailability: false,
    })
  })

  it('returns only the internal fields and preserves the original display text', async () => {
    const address = '  ул. Примерная, 7  '
    fetchMock.mockResolvedValue(
      Response.json({ ...registryFile, points: [{ ...point, address, extra: true }] }),
    )

    await expect(loadRegistry()).resolves.toEqual({
      ...registryFile,
      points: [{ ...point, address }],
    })
  })

  it('uses the flags from the published registry for the README searches', async () => {
    fetchMock.mockResolvedValue(new Response(publishedRegistry))

    const { points, hasDemoAvailability } = await loadRegistry()
    expect(hasDemoAvailability).toBe(true)
    const available = searchPickupPoints(points, 'CHBK2')
      .find(({ code }) => code === 'CHBK2')

    expect(available).toMatchObject({ address: 'ул. Водопроводная, 22' })
    expect(confirmPickupPoint(points, 'CHBK2')).toEqual(available)
    const chbk8 = confirmPickupPoint(points, 'CHBK8')
    expect(chbk8).toMatchObject({
      code: 'CHBK8',
      address: 'ул. Гузовского, 16',
      availableForPickup: true,
    })
    expect(searchPickupPoints(points, 'CHBK8')).toEqual([chbk8])
    for (const code of ['CHBK10', 'CHBK74', 'NVCH3']) {
      expect(points.find((point) => point.code === code)?.availableForPickup).toBe(false)
      expect(searchPickupPoints(points, code)).toEqual([])
      expect(confirmPickupPoint(points, code)).toBeUndefined()
    }
    expect(searchPickupPoints(points, 'ул. Несуществующая, 1')).toEqual([])
  })

  it('filters and confirms points using the availability flag independently of weight limits', async () => {
    const availablePoint = { ...point, code: 'TEST-102', availableForPickup: true }
    fetchMock.mockResolvedValue(Response.json({
      ...registryFile,
      points: [
        { ...point, verifiedParcelWeightKg: 75 },
        { ...availablePoint, verifiedParcelWeightKg: 25 },
      ],
    }))

    const { points } = await loadRegistry()

    expect(searchPickupPoints(points, point.city)).toEqual([availablePoint])
    expect(confirmPickupPoint(points, point.code)).toBeUndefined()
    expect(confirmPickupPoint(points, availablePoint.code)).toEqual(availablePoint)
  })

  it('propagates a network failure', async () => {
    const error = new TypeError('Network error')
    fetchMock.mockRejectedValue(error)

    await expect(loadRegistry()).rejects.toBe(error)
  })

  it('identifies an unsuccessful HTTP response', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }))

    await expect(loadRegistry()).rejects.toThrow('HTTP 503')
  })

  it('rejects a response with invalid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('{'))

    await expect(loadRegistry()).rejects.toThrow(SyntaxError)
  })

  it.each([
    { problem: 'null payload', data: null },
    { problem: 'missing points', data: { checkedOn: '2026-11-27' } },
    { problem: 'points as an object', data: { ...registryFile, points: {} } },
    { problem: 'invalid date format', data: { ...registryFile, checkedOn: '27.11.2026' } },
    { problem: 'invalid calendar date', data: { ...registryFile, checkedOn: '2026-02-29' } },
    { problem: 'invalid synthetic marker', data: { ...registryFile, isSynthetic: 'yes' } },
    { problem: 'invalid demo availability marker', data: { ...registryFile, hasDemoAvailability: 'yes' } },
    { problem: 'null point', data: { ...registryFile, points: [null] } },
    { problem: 'missing code', data: { ...registryFile, points: [{ city: point.city }] } },
    { problem: 'blank city', data: { ...registryFile, points: [{ ...point, city: '  ' }] } },
    { problem: 'numeric address', data: { ...registryFile, points: [{ ...point, address: 7 }] } },
    { problem: 'invalid availability', data: { ...registryFile, points: [{ ...point, availableForPickup: 'no' }] } },
    { problem: 'duplicate code', data: { ...registryFile, points: [point, { ...point, city: 'Макетный' }] } },
  ])('rejects a registry with $problem', async ({ data }) => {
    fetchMock.mockResolvedValue(Response.json(data))

    await expect(loadRegistry()).rejects.toThrow()
  })
})
