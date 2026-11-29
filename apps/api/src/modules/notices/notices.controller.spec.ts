import { NoticesController } from './notices.controller'

describe('NoticesController', () => {
  const service = { findActive: jest.fn().mockResolvedValue([]) }
  const controller = new NoticesController(service as never)

  beforeEach(() => service.findActive.mockClear())

  it('reads the notices for the signed-in user’s university', async () => {
    await controller.findActive({ session: { user: { universityId: 'u1' } } } as never)

    expect(service.findActive).toHaveBeenCalledWith('u1')
  })

  it('reads only the notices for everybody when no one is signed in', async () => {
    await controller.findActive({ session: null } as never)

    expect(service.findActive).toHaveBeenCalledWith(null)
  })
})
