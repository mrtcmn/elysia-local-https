import { $ } from 'bun'
import { build, type Options } from 'tsup'

await $`rm -rf dist`

const tsupConfig: Options = {
	entry: ['src/**/*.ts'],
	splitting: false,
	sourcemap: false,
	clean: true,
	bundle: true
}

await Promise.all([
	// ESM bundle
	build({
		outDir: 'dist',
		format: 'esm',
		target: 'node20',
		cjsInterop: false,
		...tsupConfig
	}),
	// CJS bundle
	build({
		outDir: 'dist/cjs',
		format: 'cjs',
		target: 'node20',
		...tsupConfig
	})
])

await $`tsc --project tsconfig.dts.json`
await Promise.all([$`cp dist/*.d.ts dist/cjs`])

process.exit()
