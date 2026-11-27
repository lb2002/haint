import { loadConfig, isWellFormedKey } from './config.js';

/**
 * Builds a request descriptor for the Marlow billing API. This does not make
 * a network call; it only assembles the headers and path the caller would use.
 */
export function buildRequest({ path, method = 'GET' }) {
  const { marlowApiKey } = loadConfig();
  if (!isWellFormedKey(marlowApiKey)) {
    throw new Error('MARLOW_API_KEY is missing or malformed; check .env');
  }
  if (!path?.startsWith('/')) throw new TypeError('path must start with "/"');
  return {
    method,
    url: `https://api.marlow.example${path}`,
    headers: {
      authorization: `Bearer ${marlowApiKey}`,
      accept: 'application/json',
    },
  };
}
