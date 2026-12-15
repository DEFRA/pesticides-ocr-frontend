import { landingController } from './controller.js'

export const landing = {
  plugin: {
    name: 'landing',
    register(server) {
      server.route({
        method: 'GET',
        path: '/auth/landing',
        ...landingController
      })
    }
  }
}
