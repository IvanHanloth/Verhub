import { applyStoredIntegrity, distFileIdOf, replaceVersionUrl } from "../files/download-links"
import { findPageLinkWithIntegrity, pickIntegrity, sha256FromGithubDigest } from "./download-link"
import {
  normalizeDownloadLinks,
  parseDownloadLinks,
  toGithubReleaseDownloadLinks,
} from "./version-mapping"

const HASH_A = "a".repeat(64)
const HASH_B = "b".repeat(64)

describe("download link integrity fields", () => {
  it("keeps valid fields and lowercases the hash", () => {
    expect(
      pickIntegrity({ kind: "file", sha256: "A".repeat(64), size: 12, signature: " sig " }),
    ).toEqual({ kind: "file", sha256: HASH_A, size: 12, signature: "sig" })
  })

  it("drops malformed fields instead of storing them", () => {
    expect(pickIntegrity({ kind: "zip", sha256: "abc", size: -1, signature: "" })).toEqual({
      kind: undefined,
      sha256: undefined,
      size: undefined,
      signature: undefined,
    })
  })

  it("round-trips through normalize and parse without adding empty keys", () => {
    const normalized = normalizeDownloadLinks([
      { url: " https://example.com/app.exe ", sha256: HASH_A, size: 3 },
      { url: "https://example.com/download" },
    ])
    expect(normalized).toEqual([
      { url: "https://example.com/app.exe", sha256: HASH_A, size: 3 },
      { url: "https://example.com/download" },
    ])
    expect(parseDownloadLinks(normalized)).toEqual(normalized)
  })

  it("flags a page link that carries integrity data", () => {
    expect(
      findPageLinkWithIntegrity([{ url: "https://store.example/app", kind: "page" }]),
    ).toBeNull()
    expect(
      findPageLinkWithIntegrity([
        { url: "https://store.example/app", kind: "page", sha256: HASH_A },
      ]),
    ).toBe("https://store.example/app")
  })

  it("reads the sha256 GitHub publishes on release assets", () => {
    expect(sha256FromGithubDigest(`sha256:${"A".repeat(64)}`)).toBe(HASH_A)
    expect(sha256FromGithubDigest("sha512:abc")).toBeUndefined()
    expect(sha256FromGithubDigest(undefined)).toBeUndefined()

    expect(
      toGithubReleaseDownloadLinks([
        {
          name: "app.exe",
          browser_download_url: "https://g/app.exe",
          digest: `sha256:${HASH_A}`,
          size: 9,
        },
        { name: "old.exe", browser_download_url: "https://g/old.exe", size: 9 },
      ]),
    ).toEqual([
      { url: "https://g/app.exe", name: "app.exe", kind: "file", sha256: HASH_A, size: 9 },
      { url: "https://g/old.exe", name: "old.exe", kind: "file" },
    ])
  })
})

describe("stored file integrity", () => {
  const file = {
    id: "abc123def456",
    objectKey: "f/demo/abc123def456/app.exe",
    sha256: HASH_A,
    size: 42n,
  }

  it("recognises dist urls only", () => {
    expect(distFileIdOf("https://dl.example.com/f/demo/abc123def456/app.exe")).toBe("abc123def456")
    expect(distFileIdOf("/f/demo/abc123def456/app.exe")).toBe("abc123def456")
    expect(distFileIdOf("https://example.com/download/app.exe")).toBeNull()
  })

  it("fills hash and size for links that point at a stored file", () => {
    const { links, conflict } = applyStoredIntegrity(
      [
        { url: "https://dl.example.com/f/demo/abc123def456/app.exe" },
        { url: "https://store.example/app", kind: "page" },
      ],
      [file],
    )
    expect(conflict).toBeNull()
    expect(links).toEqual([
      {
        url: "https://dl.example.com/f/demo/abc123def456/app.exe",
        kind: "file",
        sha256: HASH_A,
        size: 42,
      },
      { url: "https://store.example/app", kind: "page" },
    ])
  })

  it("ignores a url that reuses a file id under a different path", () => {
    const { links } = applyStoredIntegrity(
      [{ url: "https://dl.example.com/f/other/abc123def456/evil.exe" }],
      [file],
    )
    expect(links).toEqual([{ url: "https://dl.example.com/f/other/abc123def456/evil.exe" }])
  })

  it("reports a publisher hash that disagrees with the stored file", () => {
    const url = "https://dl.example.com/f/demo/abc123def456/app.exe"
    expect(applyStoredIntegrity([{ url, sha256: HASH_B }], [file]).conflict).toBe(url)
  })

  it("carries the mirrored file's hash when a source url is replaced", () => {
    const next = replaceVersionUrl(
      {
        downloadUrl: "https://g/app.exe",
        downloadLinks: [{ url: "https://g/app.exe", name: "app" }],
      },
      "https://g/app.exe",
      "https://dl/f/demo/x/app.exe",
      { sha256: HASH_A, size: 42 },
    )
    expect(next).toEqual({
      downloadUrl: "https://dl/f/demo/x/app.exe",
      downloadLinks: [
        { url: "https://dl/f/demo/x/app.exe", name: "app", kind: "file", sha256: HASH_A, size: 42 },
      ],
    })
  })

  it("leaves a link alone when the mirrored copy does not match its declared hash", () => {
    const next = replaceVersionUrl(
      {
        downloadUrl: "https://g/app.exe",
        downloadLinks: [{ url: "https://g/app.exe", sha256: HASH_B }],
      },
      "https://g/app.exe",
      "https://dl/f/demo/x/app.exe",
      { sha256: HASH_A, size: 42 },
    )
    expect(next).toBeNull()
  })
})
