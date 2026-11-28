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

  it('accepts an empty registry with no synthetic marker', async () => {
    fetchMock.mockResolvedValue(Response.json({ checkedOn: '2026-11-27', points: [] }))

    await expect(loadRegistry()).resolves.toEqual({
      checkedOn: '2026-11-27',
      points: [],
      isSynthetic: false,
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

  it('loads the published registry and supports the examples from the README', async () => {
    fetchMock.mockResolvedValue(new Response(publishedRegistry))

    const registry = await loadRegistry()
    const available = searchPickupPoints(registry.points, 'CHBK2')
      .find(({ code }) => code === 'CHBK2')

    expect(registry.demoParcelWeightKg).toBe(30)
    expect(available).toMatchObject({ address: 'ул. Водопроводная, 22' })
    expect(confirmPickupPoint(registry.points, 'CHBK2')).toEqual(available)
    expect(registry.points).toContainEqual(expect.objectContaining({
      code: 'CHBK8',
      availableForPickup: false,
    }))
    expect(searchPickupPoints(registry.points, 'CHBK8')).toEqual([])
    expect(confirmPickupPoint(registry.points, 'CHBK8')).toBeUndefined()
    expect(searchPickupPoints(registry.points, 'ул. Несуществующая, 1')).toEqual([])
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
    { problem: 'text demo parcel weight', data: { ...registryFile, demoParcelWeightKg: '30' } },
    { problem: 'nonpositive demo parcel weight', data: { ...registryFile, demoParcelWeightKg: 0 } },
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
