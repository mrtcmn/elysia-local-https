import { spawnSync } from 'child_process'
import { X509Certificate } from 'crypto'
import { existsSync, mkdirSync, readFileSync } from 'fs'
import path, { dirname } from 'path'
import Bun from 'bun'

type LocalHttpsEnv = {
	ENABLE_LOCAL_HTTPS?: string
	HTTPS_CERT_PATH?: string
	HTTPS_KEY_PATH?: string
	NODE_ENV?: string
}

export type LocalHttpsOptions = {
	enabled?: boolean
	certPath?: string
	keyPath?: string
	domains?: string[]
	env?: LocalHttpsEnv
}

type ListenOptions = {
	port?: number | string
	hostname?: string
	tls?: Bun.Serve.Options<undefined, never>['tls']
	[key: string]: unknown
}	

export type LocalHttpsStatus =
	| {
			enabled: true
			certPath: string
			keyPath: string
			domains: string[]
			tls: NonNullable<Bun.Serve.Options<undefined, never>['tls']>
			expiresAt?: Date
			refreshed?: boolean
			caInstalled?: boolean
	  }
	| {
			enabled: false
			certPath: string
			keyPath: string
			domains: string[]
			missing?: string[]
			reason?: string
			mkcertMissing?: boolean
			mkcertError?: string
			mkcertInstallError?: string
	  }

const DEFAULT_CERT_PATH = 'certs/local/localhost.pem'
const DEFAULT_KEY_PATH = 'certs/local/localhost-key.pem'
const DEFAULT_DOMAINS = ['localhost', '127.0.0.1', '::1']
const MIN_CERT_VALIDITY_MS = 1000 * 60 * 60 * 24 * 14 // refresh if <14 days left

const formatMkcertCommand = (certPath: string, keyPath: string, domains: string[]) =>
	`mkcert -cert-file ${certPath} -key-file ${keyPath} ${domains.map((domain) => `"${domain}"`).join(' ')}`

const resolvePath = (inputPath?: string, fallback?: string) =>
	path.resolve(process.cwd(), inputPath ?? fallback ?? '')

const normalizePathInput = (value?: string) =>
	value && value.trim().length > 0 ? value.trim() : undefined

const parseBoolean = (value?: string) => {
	if (!value) return undefined

	const normalized = value.trim().toLowerCase()
	if (['1', 'true', 'yes', 'y'].includes(normalized)) return true
	if (['0', 'false', 'no', 'n'].includes(normalized)) return false

	return undefined
}

const buildTlsConfig = (certPath: string, keyPath: string) =>
	({
		cert: Bun.file(certPath),
		key: Bun.file(keyPath)
	}) satisfies NonNullable<Bun.ServeOptions['tls']>

const getExpiry = (certPath: string) => {
	try {
		const pem = readFileSync(certPath)
		const cert = new X509Certificate(pem)
		return new Date(cert.validTo)
	} catch {
		return undefined
	}
}

const isExpiringSoon = (certPath: string) => {
	const expiry = getExpiry(certPath)
	if (!expiry) return { expiring: true, expiresAt: undefined as Date | undefined }
	const expiring = expiry.getTime() - Date.now() < MIN_CERT_VALIDITY_MS
	return { expiring, expiresAt: expiry }
}

const hasMkcertBinary = () => {
	const result = spawnSync('mkcert', ['-help'], { stdio: 'ignore' })
	return result.status === 0
}

const installMkcertCA = () => {
	const result = spawnSync('mkcert', ['-install'], { encoding: 'utf8' })
	if (result.status !== 0) {
		const errorText = [result.stderr, result.stdout].filter(Boolean).join('\n').trim()
		return { success: false, error: errorText || 'mkcert -install failed' }
	}

	return { success: true }
}

const ensureMkcertCertificate = (certPath: string, keyPath: string, domains: string[]) => {
	if (!hasMkcertBinary()) {
		return { success: false, missingBinary: true }
	}

	const installResult = installMkcertCA()
	if (!installResult.success) {
		return { success: false, installError: installResult.error }
	}

	mkdirSync(dirname(certPath), { recursive: true })
	mkdirSync(dirname(keyPath), { recursive: true })

	const args = ['-cert-file', certPath, '-key-file', keyPath, ...domains]
	const result = spawnSync('mkcert', args, { encoding: 'utf8' })

	if (result.status !== 0) {
		const errorText = [result.stderr, result.stdout].filter(Boolean).join('\n').trim()
		return { success: false, error: errorText || 'mkcert failed to generate certificate' }
	}

	return { success: true, expiresAt: getExpiry(certPath), caInstalled: true }
}

export const formatLocalHttpsHint = (status: LocalHttpsStatus) => {
	if (status.enabled) {
		const expiryText = status.expiresAt ? ` (expires ${status.expiresAt.toISOString()})` : ''
		const refreshedText = status.refreshed ? ' (auto-generated)' : ''
		const caText = status.caInstalled ? ' (mkcert root installed)' : ''
		return `✅ Local HTTPS enabled with mkcert files at ${status.certPath} and ${status.keyPath}${expiryText}${refreshedText}${caText}`
	}

	if (status.mkcertMissing) {
		return [
			'⚠️  Local HTTPS requested but mkcert is not installed.',
			'Install mkcert and try again:',
			'  brew install mkcert nss',
			'  mkcert -install'
		].join('\n')
	}

	if (status.mkcertError) {
		return [
			'⚠️  mkcert failed to generate certificates automatically.',
			`Error: ${status.mkcertError}`,
			'Try running manually:',
			`  ${formatMkcertCommand(status.certPath, status.keyPath, status.domains)}`
		].join('\n')
	}

	if (status.mkcertInstallError) {
		return [
			'⚠️  mkcert root CA installation failed.',
			`Error: ${status.mkcertInstallError}`,
			'Try running manually:',
			'  mkcert -install'
		].join('\n')
	}

	if (status.missing?.length) {
		const filesList = status.missing.map((file) => `- ${file}`).join('\n')
		return [
			'⚠️  Local HTTPS requested but certificate files are missing:',
			filesList,
			'Generate them with mkcert:',
			'  mkcert -install',
			`  ${formatMkcertCommand(status.certPath, status.keyPath, status.domains)}`
		].join('\n')
	}

	return undefined
}

const resolveTlsStatus = (options?: LocalHttpsOptions): LocalHttpsStatus => {
	const env = options?.env ?? process.env

	const envEnabled = parseBoolean(env.ENABLE_LOCAL_HTTPS)
	const defaultEnabled = envEnabled ?? env.NODE_ENV !== 'production'
	const enabled = options?.enabled ?? defaultEnabled

	const certPath = resolvePath(
		normalizePathInput(options?.certPath ?? env.HTTPS_CERT_PATH),
		DEFAULT_CERT_PATH
	)
	const keyPath = resolvePath(normalizePathInput(options?.keyPath ?? env.HTTPS_KEY_PATH), DEFAULT_KEY_PATH)
	const domains = options?.domains?.length ? options.domains : DEFAULT_DOMAINS

	if (!enabled) {
		return {
			enabled: false,
			certPath,
			keyPath,
			domains,
			reason: 'Local HTTPS disabled'
		}
	}

	const missing = [certPath, keyPath].filter((filepath) => !existsSync(filepath))
	let expiresAt: Date | undefined
	let expiring = true

	if (missing.length === 0) {
		const expiringResult = isExpiringSoon(certPath)
		expiring = expiringResult.expiring
		expiresAt = expiringResult.expiresAt
	}

	let refreshed = false
	let caInstalled = false
	if (missing.length > 0 || expiring) {
		const mkcertResult = ensureMkcertCertificate(certPath, keyPath, domains)
		refreshed = mkcertResult.success
		expiresAt = mkcertResult.expiresAt ?? expiresAt
		caInstalled = mkcertResult.caInstalled ?? caInstalled

		if (!mkcertResult.success) {
			const stillMissing = [certPath, keyPath].filter((filepath) => !existsSync(filepath))
			return {
				enabled: false,
				certPath,
				keyPath,
				domains,
				missing: stillMissing.length > 0 ? stillMissing : missing,
				mkcertMissing: mkcertResult.missingBinary,
				mkcertError: mkcertResult.error,
				mkcertInstallError: mkcertResult.installError,
				reason: mkcertResult.missingBinary ? 'mkcert binary not found' : 'Failed to generate TLS files'
			}
		}
	}

	if (!existsSync(certPath) || !existsSync(keyPath)) {
		return {
			enabled: false,
			certPath,
			keyPath,
			domains,
			missing: [certPath, keyPath].filter((filepath) => !existsSync(filepath)),
			reason: 'TLS files not found'
		}
	}

	return {
		enabled: true,
		certPath,
		keyPath,
		domains,
		expiresAt: expiresAt ?? getExpiry(certPath),
		refreshed,
		caInstalled,
		tls: buildTlsConfig(certPath, keyPath)
	}
}

/**
 * Elysia `.listen()` wrapper that automatically configures local HTTPS using mkcert.
 * Pass all listen options through; TLS configuration is added when local HTTPS is enabled.
 *
 * @example
 * app.listen(localHttps({ port: 3000 }))
 */
export const localHttps = <T extends ListenOptions>(options: T, overrides?: LocalHttpsOptions): T => {
	const status = resolveTlsStatus(overrides)

	const hint = formatLocalHttpsHint(status)
	if (hint) {
		// eslint-disable-next-line no-console
		;(status.enabled ? console.log : console.warn)(hint)
	}

	if (status.enabled) {
		return { ...options, tls: status.tls }
	}

	return options
}

export const getLocalHttpsStatus = (options?: LocalHttpsOptions) => resolveTlsStatus(options)
