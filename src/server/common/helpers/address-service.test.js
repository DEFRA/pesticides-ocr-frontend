import { findAddresses } from './address-service.js'

describe('#findAddresses', () => {
  test.each([
    [{ postcode: 'AA3 1AB' }],
    [{ postcode: 'aa31ab', building: 'Lower Meadow Barn' }],
    [{}],
    [undefined]
  ])('Should find no addresses for %o, as the address service is not connected', async (search) => {
    expect(await findAddresses(search)).toEqual([])
  })
})
