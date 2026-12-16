import { next } from '@vercel/functions';
import { createPasswordGate, privateHeaders } from './server/auth.mjs';

export const config = { runtime: 'nodejs' };
const protect = createPasswordGate();

export default async function proxy(request) {
  const denied = await protect(request);
  return denied || next({ headers: privateHeaders });
}
