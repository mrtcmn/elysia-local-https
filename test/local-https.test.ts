import { describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { formatLocalHttpsHint, getLocalHttpsStatus, localHttps } from '../src'

const SAMPLE_CERT = `-----BEGIN CERTIFICATE-----
MIIDCTCCAfGgAwIBAgIUWvSlJtT8PmXN46KKDvkkdHYpSmswDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJbG9jYWxob3N0MB4XDTI1MTEyNTE4NDIxN1oXDTI2MTEy
NTE4NDIxN1owFDESMBAGA1UEAwwJbG9jYWxob3N0MIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEAxPLA2Ht7hInEX5rM0/cjHgD1ZcYW/aLOIUt6MqdUt2/i
uz9M/dqzWgqspuihPJa8+hvlSTnWHEybVlp38TqCaSzRUaguku3AA6YTQNTOCozR
O5rnNtcgXMfHF9wDtkkiG3AA0h2PEhx+XLITCRVTrBIglmzL5nbW6R7Hrdu8vdCl
jA165RkCImvjPemXzj9FoKZ0Pm+BrBAb/1rKhi63w8V1LLytMt8niKomVbY9miT7
Q0WsGRi37H0wY4cOX4JFzj9N4xCzaLmBNf8xyOn8Q1PgRsp9Qy9RGyKKF7ISa8rQ
WZvQtZalL5mB8rofZUlqNF8dRl8I16TnRWS+UkeDUwIDAQABo1MwUTAdBgNVHQ4E
FgQUxAoamWry5NcHeguyVgmdGX8IcCkwHwYDVR0jBBgwFoAUxAoamWry5NcHeguy
VgmdGX8IcCkwDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAIiZm
sm7mJt2Dfkf8V4DPs3HzqpuyIt0uO/7DM7u3o6q6sMrVY8dY0wG/Su6kekGLcAEf
jGMqRlJGCLYVxqzAchuFI5fDZtUxBkH9kKzL/JzsAg9tS97x4NsMhBTDtgkdS4qt
YiZyJaPUk/ODh/Jhc811kw+0ZC7Wmx5hir+f5x56AaZPWsKIkSCT0IrBjWBi9OXx
v7Wdc8itCjH9JpWeSo6+VfXyPXa+Oo57AM962OxoVUqwoHmmAnQe55HAwO6DYr2+
xrv+rzb7ro1GL6U5Y1Bk7Xkh174aMj9/OBCxx78/FpgmW7lc1eIZHkKLZJ/Wqj2w
X2DhXRrUJQ6YfPO9nw==
-----END CERTIFICATE-----`

const SAMPLE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDE8sDYe3uEicRf
mszT9yMeAPVlxhb9os4hS3oyp1S3b+K7P0z92rNaCqym6KE8lrz6G+VJOdYcTJtW
WnfxOoJpLNFRqC6S7cADphNA1M4KjNE7muc21yBcx8cX3AO2SSIbcADSHY8SHH5c
shMJFVOsEiCWbMvmdtbpHset27y90KWMDXrlGQIia+M96ZfOP0WgpnQ+b4GsEBv/
WsqGLrfDxXUsvK0y3yeIqiZVtj2aJPtDRawZGLfsfTBjhw5fgkXOP03jELNouYE1
/zHI6fxDU+BGyn1DL1EbIooXshJrytBZm9C1lqUvmYHyuh9lSWo0Xx1GXwjXpOdF
ZL5SR4NTAgMBAAECggEAYhk2RD4xdoF2rlY5SyUwuTup/+EMx5ZFzSC+w6dEU8Bn
s3Piwhkit6lUeSirUzYT+BJYAULNKrhfsUILtzy5A3E+68j1Nds1hru8oFC/NlMQ
zvsnytGZvY0G1pQQx0WjNv5xcjcl8dP+fuZ2A9K7JBy9XZ/gajFsd56MwEUQvIxm
fuphlHmANNd12/YvRSYpI+UEE+Xx4+ASbwa/k+y7fe9FmP1o+NWOc5BPI2mCIrhu
v6ty7D5YHlUFBsNyNOjqKwMFOBFJaHHG3hjZw0I+tHMrI0EpTATFgTGYJC92gO7U
vdYODd+HxYKT0A8v4MrDoQo0Npntvk10+LMBLgkHlQKBgQDmQCssHUxzzGaktw0s
E9Hqdb0VKYvFIO+F+H+8T6QC3oQJksgcWMg46dOyoDUNiRRdlaDGXdPGEKln4IBy
IHvwDFXeA6VXYjzUOKESSJ2q4iVR/FyiNoi2QfMSrFWRkMl25beuEd4iDaFsoR0k
G8N71FfbPC5vIA9uM6A+o9gIZQKBgQDa+SwakU1jSHW4hq4oRCRxq7BQpAPnQQeX
GLMMFyGIw/+Ldmv9FeAGpPbj2ySA0idJytjoIjiME3miHBuPrxgY4Ngll/7gju8F
lcrxoHWVlyNKKFAS+rD/6Y4w4jHhBL9H121bVADOKN0Xa2IMFuhqUvrmg45dOkkz
VaCM9UT1VwKBgEgN2rTScmNmmtR/CFs71Jw3vjVKLBhDh1F4g5jNn3jaY52PVpow
WnAdFIe4xQF4XWwv8AFDyYsZGbqNMgUFD2P+qDxzDaH79yc+lYFgQh8A6Ebw35hP
0paeqs+0KI8GLVXM659Irigf9d1FyhXLrnAo8lmESs+xy8Jj24jewzNVAoGACY5O
Kmqk4exLlt3pw8AVhxBjBWHi+biQyDs/tQtdX0aOZFuqosTNnfyc+ZyanzSMml/L
z3WO2i4PZM+tNDwD5TIKvLlBWjNiou/Ch4DlIL4TwCy6MdnW15QtrFxyqMs4Pb5c
+1tTHawS2e7JvJVTVzB/2odrMw5UG3VlKEGb3MkCgYBBXjFgkbBBXzbBEu8FL+pK
ZNNFHQ52gdblO5u5w32odUtMnLPKL+zMrrtBiZz6r8PVSFEKhRywYRWGKzxz+Ksq
ObdfECZYpk3A7C00a8kUjhGfdQE7PMwT+1C98P/NC39es3PWRDt3/e+W02krWdVY
vVJPCzld/InL0NBLe/XLew==
-----END PRIVATE KEY-----`

const writeCertFiles = () => {
	const dir = mkdtempSync(join(tmpdir(), 'local-https-'))
	const certPath = join(dir, 'cert.pem')
	const keyPath = join(dir, 'key.pem')

	writeFileSync(certPath, `${SAMPLE_CERT}\n`)
	writeFileSync(keyPath, `${SAMPLE_KEY}\n`)

	return { dir, certPath, keyPath }
}

describe('getLocalHttpsStatus', () => {
	it('disables when NODE_ENV is production by default', () => {
		const status = getLocalHttpsStatus({ env: { NODE_ENV: 'production' } })

		expect(status.enabled).toBe(false)
		expect(status.reason).toBe('Local HTTPS disabled')
		expect(status.domains).toEqual(['localhost', '127.0.0.1', '::1'])
	})

	it('enables when files exist and ENABLE_LOCAL_HTTPS is true', () => {
		const { dir, certPath, keyPath } = writeCertFiles()

		const status = getLocalHttpsStatus({
			certPath,
			keyPath,
			env: { ENABLE_LOCAL_HTTPS: 'true', NODE_ENV: 'production' }
		})

		rmSync(dir, { recursive: true, force: true })

		expect(status.enabled).toBe(true)
		expect(status.certPath.endsWith('cert.pem')).toBe(true)
		expect(status.keyPath.endsWith('key.pem')).toBe(true)
		expect(status.tls).toBeDefined()
	})

	it('returns mkcert hint when binary is missing', () => {
		const hint = formatLocalHttpsHint({
			enabled: false,
			certPath: '/tmp/cert.pem',
			keyPath: '/tmp/key.pem',
			domains: ['example.test'],
			mkcertMissing: true
		})

		expect(hint).toContain('mkcert is not installed')
		expect(hint).toContain('mkcert -install')
	})
})

describe('localHttps', () => {
	it('passes through options when disabled', () => {
		const input = { port: 1234 }
		const output = localHttps(input, { enabled: false })

		expect(output).toBe(input)
	})

	it('injects tls when enabled and files are present', () => {
		const { dir, certPath, keyPath } = writeCertFiles()

		const output = localHttps({ port: 8080 }, { certPath, keyPath, env: { ENABLE_LOCAL_HTTPS: 'true' } })
		rmSync(dir, { recursive: true, force: true })

		expect(output.port).toBe(8080)
		expect(output.tls).toBeDefined()
	})
})
