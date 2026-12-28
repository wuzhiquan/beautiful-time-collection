import 'express'

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string
    authUser?: { id: string }
  }
}

export {}
