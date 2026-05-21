import { type Page } from '@playwright/test'
import * as crypto from 'crypto'

const DEV_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_that_is_at_least_32_chars_long!!'

/**
 * Generate a dev JWT token for E2E testing (same algorithm as backend DevTokenGenerator).
 * This runs in Node.js — no need for jjwt import.
 */
export function generateToken(tenantId: string, userId: string, roleCode: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    tenant_id: tenantId,
    user_id: userId,
    role_code: roleCode,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url')

  const hmac = crypto.createHmac('sha256', DEV_SECRET)
  hmac.update(`${header}.${payload}`)
  const signature = hmac.digest('base64url')

  return `${header}.${payload}.${signature}`
}

/** Dev tokens for different roles */
export const OPERATOR_TOKEN = generateToken('T-DEMO-001', 'U-1001', 'case_operator')
export const RESTRICTED_TOKEN = generateToken('T-DEMO-001', 'U-1003', 'restricted_viewer')

/** Generate a platform JWT (no tenant_id, has platform_role) */
export function generatePlatformToken(userId: string, platformRole: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({
    user_id: userId,
    platform_role: platformRole,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url')

  const hmac = crypto.createHmac('sha256', DEV_SECRET)
  hmac.update(`${header}.${payload}`)
  const signature = hmac.digest('base64url')

  return `${header}.${payload}.${signature}`
}

export const PLATFORM_ADMIN_TOKEN = generatePlatformToken('P-ADMIN-001', 'platform_admin')
export const PLATFORM_SUPPORT_TOKEN = generatePlatformToken('P-SUPPORT-001', 'platform_support')

/**
 * Login the app by injecting JWT into localStorage and navigating.
 */
export async function login(page: Page, token: string) {
  // Set token in localStorage before navigating
  await page.goto('/login')
  await page.evaluate((t) => {
    localStorage.setItem('lc_token', t)
  }, token)
  await page.goto('/cases')
  await page.waitForSelector('.case-workbench, .case-list-page, .personal-dashboard-page', { timeout: 15_000 })
}

/** Login to platform console */
export async function platformLogin(page: Page, token: string) {
  await page.goto('/platform/login')
  await page.evaluate((t) => {
    localStorage.setItem('lc_platform_token', t)
  }, token)
  await page.goto('/platform')
}
