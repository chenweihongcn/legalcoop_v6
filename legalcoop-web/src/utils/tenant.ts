/**
 * Tenant slug resolution and reserved-slug validation.
 *
 * Production:  liangjian.legalcoop.cn  → slug = 'liangjian'
 * Dev fallback: localhost:5173/t/liangjian/login → slug = 'liangjian'
 */

/** System subdomains that must never be inferred as tenant slugs */
export const RESERVED_SLUGS = new Set([
  'www', 'api', 'admin', 'platform', 'open', 'public', 'static', 'assets',
  'mail', 'm', 'app', 'support', 'help',
  'docs', 'legalcoop', 'root', 'system', 'superadmin', 'login', 'logout',
  'register', 'gateway', 'institution', 'tenant', 'case', 'cases', 'user',
  'users', 'settings',
])

/** Known top-level domains used by the product */
const PRODUCT_DOMAINS = ['legalcoop.cn']

/**
 * Resolve the current tenant slug from the environment.
 *
 * 1. Subdomain: `liangjian.legalcoop.cn` → `'liangjian'`
 * 2. Path fallback: `/t/liangjian/login` → `'liangjian'`
 * 3. Otherwise: `''`
 */
export function resolveSlug(): string {
  const host = window.location.hostname
  const parts = host.split('.')

  // Production: check if host matches *.legalcoop.cn (or other product domains)
  if (parts.length >= 3) {
    const baseDomain = parts.slice(-2).join('.')
    if (PRODUCT_DOMAINS.includes(baseDomain)) {
      const sub = parts[0]!.toLowerCase()
      if (sub && !RESERVED_SLUGS.has(sub)) return sub
    }
  }

  // Dev: *.localhost subdomain → e.g. teamtest.localhost:5173
  if (parts.length === 2 && parts[1] === 'localhost') {
    const sub = parts[0]!.toLowerCase()
    if (sub && !RESERVED_SLUGS.has(sub)) return sub
  }

  // Dev fallback: /t/{slug}/...
  const m = window.location.pathname.match(/^\/t\/([^/]+)/)
  return m ? m[1]! : ''
}

/** Check whether a candidate slug is reserved */
export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase().trim())
}

/** Is the current environment running under a product subdomain? */
export function isSubdomainMode(): boolean {
  const host = window.location.hostname
  const parts = host.split('.')
  if (parts.length >= 3 && PRODUCT_DOMAINS.includes(parts.slice(-2).join('.'))) return true
  // Dev: *.localhost subdomain
  if (parts.length === 2 && parts[1] === 'localhost') {
    const sub = parts[0]!.toLowerCase()
    return !!sub && !RESERVED_SLUGS.has(sub)
  }
  return false
}
