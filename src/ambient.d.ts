declare module 'node:vm' {
	function runInNewContext(
		code: string,
		contextObject?: Record<string, unknown>,
		options?: { timeout?: number }
	): unknown;
	const vm: {
		runInNewContext: typeof runInNewContext;
	};
	export default vm;
}
