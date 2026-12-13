import type { Config } from "jest"

const config: Config = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: ".",
  testRegex: ".*\\.spec\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": ["ts-jest", { tsconfig: "tsconfig.json" }],
  },
  collectCoverageFrom: ["src/**/*.(t|j)s"],
  coverageDirectory: "./coverage",
  testEnvironment: "node",
  // 按现有覆盖率取的下限，只防倒退；补了测试就往上调。
  coverageThreshold: {
    global: {
      statements: 75,
      lines: 75,
      functions: 67,
      branches: 60,
    },
  },
}

export default config
