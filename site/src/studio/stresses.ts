import type { APIRoute } from 'astro'
import { stressesFor } from '../pronunciation'

export const prerender = false

export const GET: APIRoute = ({ url }) =>
  Response.json(stressesFor((url.searchParams.get('text') ?? '').slice(0, 500)))
