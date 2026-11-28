export function createOnce<A extends unknown[], T>(fn: (...args: A) => Promise<T>): (...args: A) => Promise<T>
