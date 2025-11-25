import { Elysia } from 'elysia'
import { localHttps } from '../src'

const app = new Elysia().get('/', () => 'Local HTTPS demo 🔒')

const server = app.listen(
	localHttps({
		port: 3000
	})
)

console.log(`✅ Server running at https://${server.server?.hostname}:${server.server?.port}`)
