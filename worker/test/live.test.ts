import { describe, expect, it } from 'vitest'
import { selectLayersForPoint } from '../src/catalog'
import { isLiveQueryable, normalizeLiveProperties, queryLiveLayer } from '../src/live'
import { findLayer } from '../src/catalog'

describe('live state services', () => {
  it('selects live parcel and water layers for Great Plains and western points', () => {
    const texas = selectLayersForPoint({ lon: -97.74, lat: 30.27, layers: ['tx-wells', 'tx-basins'] })
    expect(texas.queried.map(layer => layer.id).sort()).toEqual(['tx-basins', 'tx-wells'])

    const reno = selectLayersForPoint({ lon: -119.81, lat: 39.53, layers: ['nv-parcels'] })
    expect(reno.queried.map(layer => layer.id)).toEqual(['nv-parcels'])

    const pierre = selectLayersForPoint({ lon: -100.35, lat: 44.37, layers: ['sd-pods', 'sd-wells'] })
    expect(pierre.queried.map(layer => layer.id).sort()).toEqual(['sd-pods', 'sd-wells'])
  })

  it('normalizes live attributes and drops mailing fields', () => {
    expect(normalizeLiveProperties('nv-parcels', {
      APN: '1309202',
      OwnerName: 'Example Owner',
      Acres: 0.13,
      County: 'Washoe',
      MailAddress: 'PO Box 9',
    })).toMatchObject({ pid: '1309202', o: 'Example Owner', cty: 'Washoe' })
    expect(JSON.stringify(normalizeLiveProperties('nv-parcels', { APN: '1', MailAddress: 'PO Box 9' }))).not.toContain('PO Box')
    expect(normalizeLiveProperties('sd-pods', {
      permit: '135-3',
      name: 'CITY OF PIERRE',
      status: 'LICENSE',
      use_: 'MUNICIPAL',
      priority: '1955-11-22',
      source: 'GROUNDWATER',
      cfs: 1.28,
    })).toMatchObject({ wr: '135-3', o: 'CITY OF PIERRE', src: 'GROUNDWATER', pd: '1955-11-22' })
    expect(isLiveQueryable(findLayer('sd-pods')!)).toBe(true)
    expect(isLiveQueryable(findLayer('fl-parcels')!)).toBe(true)
    expect(isLiveQueryable(findLayer('la-ogwells')!)).toBe(true)
    expect(isLiveQueryable(findLayer('fl-springs')!)).toBe(true)
    expect(isLiveQueryable(findLayer('us-public-land')!)).toBe(false)
    expect(normalizeLiveProperties('fl-parcels', {
      PARCEL_ID: '07702-000-000',
      OWN_NAME: 'Example Owner',
      OWN_ADDR1: 'PO Box 9',
    })).toMatchObject({ pid: '07702-000-000', o: 'Example Owner' })
    expect(JSON.stringify(normalizeLiveProperties('fl-parcels', { PARCEL_ID: '1', OWN_ADDR1: 'PO Box 9' }))).not.toContain('PO Box')
    expect(normalizeLiveProperties('la-ogwells', {
      API_NUM: '17017884600000',
      WELL_NAME: 'Example Well',
      PARISH_NAME: 'CADDO',
      WELL_STATUS_CODE: '09',
    })).toMatchObject({ id: '17017884600000', name: 'Example Well', cty: 'CADDO' })
  })

  it('queries a live service and keeps features inside the radius', async () => {
    const layer = findLayer('sd-pods')!
    const result = await queryLiveLayer(layer, -100.35, 44.37, 400, async () => new Response(JSON.stringify({
      features: [{
        attributes: { permit: '135-3', name: 'CITY OF PIERRE', status: 'LICENSE', source: 'GROUNDWATER', priority: '1955-11-22' },
        geometry: { x: -100.35, y: 44.37 },
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    expect(result.error).toBeUndefined()
    expect(result.features[0]?.properties).toMatchObject({ wr: '135-3', o: 'CITY OF PIERRE' })
  })
})
