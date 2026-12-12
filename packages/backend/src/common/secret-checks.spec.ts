import { findSecretProblems } from "./secret-checks"

describe("findSecretProblems", () => {
  it("accepts strong values", () => {
    expect(
      findSecretProblems({ JWT_SECRET: "x".repeat(48), API_KEY_SALT: "some-unique-salt" }),
    ).toEqual([])
  })

  it("flags missing values", () => {
    expect(findSecretProblems({})).toHaveLength(2)
  })

  it("flags template placeholders and short secrets", () => {
    expect(
      findSecretProblems({
        JWT_SECRET: "change-this-very-strong-jwt-secret",
        API_KEY_SALT: "change-this-unique-api-key-salt",
      }),
    ).toHaveLength(2)
    expect(findSecretProblems({ JWT_SECRET: "short", API_KEY_SALT: "salt" })).toHaveLength(1)
  })
})
