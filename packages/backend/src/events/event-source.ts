import { createHash } from "node:crypto"

/**
 * 新标识限额用的来源桶。
 *
 * IPv4 按单个地址计。IPv6 按 /64 计：一个终端用户通常拿到的就是整个 /64，
 * 按单个地址计的话换一个后缀就是一个新来源，限额形同虚设。
 *
 * 认不出格式时原样返回——宁可按字符串分桶，也不要把所有怪地址并进同一个桶
 * 互相挤占额度。
 */
export function sourceBucket(ip: string): string {
  const trimmed = ip.trim().toLowerCase()
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(trimmed)
  if (mapped?.[1]) {
    return mapped[1]
  }
  if (!trimmed.includes(":")) {
    return trimmed
  }

  // 去掉 zone id（fe80::1%eth0），再把 "::" 展开成完整的 8 组。
  const address = trimmed.split("%")[0] ?? trimmed
  const [head = "", tail] = address.split("::")
  const headGroups = head ? head.split(":") : []
  const tailGroups = tail ? tail.split(":") : []
  const groups =
    tail === undefined
      ? headGroups
      : [
          ...headGroups,
          ...Array<string>(Math.max(8 - headGroups.length - tailGroups.length, 0)).fill("0"),
          ...tailGroups,
        ]

  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    return trimmed
  }

  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`
}

/**
 * 来源桶的哈希，带项目与日期做盐。
 *
 * 同一个地址隔天、跨项目的哈希都不同，表里的行无法用来跨天追踪某个地址；
 * 限额只需要「今天这个来源带进来了几个新标识」，不需要更多。
 */
export function hashSource(projectKey: string, dayBucket: number, ip: string): string {
  return createHash("sha256")
    .update(`${projectKey}\n${dayBucket}\n${sourceBucket(ip)}`)
    .digest("hex")
}
