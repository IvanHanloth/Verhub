/** 单元测试用的直通缓存：每次都执行 load。 */
export const passthroughCache = {
  remember: <T>(_key: readonly unknown[], load: () => Promise<T>): Promise<T> => load(),
} as never
