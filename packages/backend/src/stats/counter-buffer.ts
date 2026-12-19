export type CounterEntry<T> = { row: T; count: number }

/**
 * 缓冲里不同维度组合的上限。版本号等维度由客户端填写，数据库长时间不可用时也会持续
 * 累积，不设上限内存会被撑满。
 */
export const MAX_BUFFERED_COUNTERS = 20_000

/** 按维度组合累加次数的内存缓冲。 */
export class CounterBuffer<T extends object> {
  private entries = new Map<string, CounterEntry<T>>()
  private dropped = 0

  constructor(private readonly capacity = MAX_BUFFERED_COUNTERS) {}

  /** 已有的组合照常累加；缓冲已满时丢弃新组合并计入 dropped。 */
  add(row: T, count = 1): void {
    const key = JSON.stringify(Object.values(row))
    const existing = this.entries.get(key)
    if (existing) {
      existing.count += count
      return
    }
    if (this.entries.size >= this.capacity) {
      this.dropped += count
      return
    }
    this.entries.set(key, { row, count })
  }

  /** 取走全部累加结果，缓冲归零。 */
  drain(): CounterEntry<T>[] {
    const drained = [...this.entries.values()]
    this.entries = new Map()
    return drained
  }

  /** 写入失败时放回，与期间新累加的合并。 */
  restore(entries: CounterEntry<T>[]): void {
    for (const { row, count } of entries) {
      this.add(row, count)
    }
  }

  takeDropped(): number {
    const { dropped } = this
    this.dropped = 0
    return dropped
  }
}
