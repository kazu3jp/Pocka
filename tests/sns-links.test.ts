import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createAccountSchema,
  normalizeSnsHandle,
  profileSchema,
  snsLinkDisplay,
  snsLinkSchema,
  snsLinkUrl,
  snsLinksSchema,
  type SnsPlatform,
} from "@pocka/domain";

const accepted: [SnsPlatform, string, string][] = [
  ["x", "@pocka_app", "pocka_app"],
  ["x", "https://twitter.com/pocka_app", "pocka_app"],
  ["x", "https://x.com/pocka_app/", "pocka_app"],
  ["x", "x.com/pocka_app", "pocka_app"],
  ["github", "https://github.com/kazu3jp", "kazu3jp"],
  ["github", "kazu3jp", "kazu3jp"],
  ["zenn", "https://zenn.dev/pocka", "pocka"],
  ["zenn", "@pocka", "pocka"],
  ["qiita", "https://qiita.com/pocka-app", "pocka-app"],
  ["note", "note.com/pocka_app/", "pocka_app"],
  ["bluesky", "@Pocka.bsky.social", "pocka.bsky.social"],
  ["bluesky", "pocka", "pocka.bsky.social"],
  ["bluesky", "https://bsky.app/profile/pocka.dev", "pocka.dev"],
  ["website", "pocka.dev", "https://pocka.dev/"],
  ["website", "https://www.pocka.dev/about", "https://www.pocka.dev/about"],
  ["website", "http://pocka.dev/", "http://pocka.dev/"],
];

test("handles, the service's own profile URLs and websites normalize to one value", () => {
  for (const [platform, input, value] of accepted)
    assert.equal(normalizeSnsHandle(platform, input), value, input);
});

test("dangerous schemes, other hosts and non-profile paths are rejected", () => {
  const rejected: [SnsPlatform, string][] = [
    ["x", "javascript:alert(1)"],
    ["x", "JaVaScRiPt:alert(1)"],
    ["x", "data:text/html,<script>alert(1)</script>"],
    ["x", "file:///etc/passwd"],
    ["x", "pocka://exchange?code=x"],
    ["x", "https://evil.example/pocka_app"],
    ["x", "https://x.com.evil.example/pocka_app"],
    ["x", "https://user:pass@x.com/pocka_app"],
    ["x", "https://x.com:8443/pocka_app"],
    ["x", "https://x.com/pocka_app/status/1"],
    ["x", "https://x.com/home"],
    ["x", "https://twitter.com/intent/tweet"],
    ["x", "@name with space"],
    ["x", "name\nnewline"],
    ["x", "a".repeat(16)],
    ["x", ""],
    ["x", "   "],
    ["github", "-bad"],
    ["github", "bad-"],
    ["github", "a".repeat(40)],
    ["github", "https://github.com/orgs"],
    ["zenn", "https://zenn.dev/articles"],
    ["zenn", "https://zenn.dev/pocka/articles/abc"],
    ["qiita", "https://qiita.com/items"],
    ["note", "https://x.com/pocka_app"],
    ["bluesky", "https://bsky.app/search"],
    ["bluesky", "bad_name.bsky.social"],
    ["website", "javascript:alert(1)"],
    ["website", "data:text/html,hi"],
    ["website", "ftp://pocka.dev"],
    ["website", "https://user:pass@pocka.dev"],
    ["website", "https://pocka.dev:8443"],
    ["website", "http://localhost/"],
    ["website", "https://127.0.0.1/"],
    ["website", "https://github.com/kazu3jp"],
    ["website", `https://pocka.dev/${"a".repeat(300)}`],
    ["x", `https://x.com/${"a".repeat(300)}`],
  ];
  for (const [platform, input] of rejected)
    assert.equal(normalizeSnsHandle(platform, input), null, input);
});

test("opened URLs are rebuilt from a fixed https template, or the canonical website", () => {
  assert.equal(
    snsLinkUrl({ platform: "x", value: "pocka_app" }),
    "https://x.com/pocka_app",
  );
  assert.equal(
    snsLinkUrl({ platform: "bluesky", value: "pocka.bsky.social" }),
    "https://bsky.app/profile/pocka.bsky.social",
  );
  assert.equal(
    snsLinkUrl({ platform: "website", value: "https://pocka.dev/" }),
    "https://pocka.dev/",
  );
  // Stale or tampered cached values never produce a URL.
  assert.equal(snsLinkUrl({ platform: "x", value: "@pocka_app" }), null);
  assert.equal(snsLinkUrl({ platform: "x", value: "javascript:1" }), null);
  assert.equal(
    snsLinkUrl({ platform: "website", value: "javascript:alert(1)" }),
    null,
  );
  assert.equal(snsLinkUrl({ platform: "website", value: "pocka.dev" }), null);
  assert.equal(
    snsLinkUrl({ platform: "evil" as SnsPlatform, value: "pocka" }),
    null,
  );
  for (const platform of ["x", "zenn", "qiita", "note", "github"] as const)
    assert.match(
      snsLinkUrl({ platform, value: "abc" })!,
      /^https:\/\/(x\.com|zenn\.dev|qiita\.com|note\.com|github\.com)\/abc$/,
    );
});

test("a website shows without https:// and reads back to the same URL", () => {
  for (const value of [
    "https://pocka.dev/",
    "https://pocka.dev/about/",
    "https://pocka.dev/a?b=1#c",
    "http://pocka.dev/",
  ]) {
    const shown = snsLinkDisplay({ platform: "website", value });
    assert.equal(normalizeSnsHandle("website", shown), value, shown);
  }
  assert.equal(
    snsLinkDisplay({ platform: "website", value: "https://pocka.dev/" }),
    "pocka.dev",
  );
});

test("stored links must be canonical, unique per service and limited", () => {
  assert.equal(
    snsLinkSchema.safeParse({ platform: "x", value: "pocka_app" }).success,
    true,
  );
  for (const link of [
    { platform: "x", value: "https://x.com/pocka_app" },
    { platform: "x", value: "@pocka_app" },
    { platform: "x", value: "pocka_app", url: "https://evil.example" },
    { platform: "instagram", value: "pocka" },
    { platform: "website", value: "pocka.dev" },
  ])
    assert.equal(snsLinkSchema.safeParse(link).success, false);
  assert.equal(
    snsLinksSchema.safeParse([
      { platform: "x", value: "a" },
      { platform: "x", value: "b" },
    ]).success,
    false,
  );
  assert.equal(
    snsLinksSchema.safeParse(
      ["x", "github", "zenn", "qiita", "note", "x", "github", "zenn"].map(
        (platform) => ({ platform, value: "abcd" }),
      ),
    ).success,
    false,
  );
});

test("profiles without SNS links stay valid, and updates may omit the field", () => {
  const base = {
    name: "ハルカ",
    role: "",
    interests: [],
    avatar: { type: "initial", color: "#fff", motif: "rocket" },
    links: { github: "" },
  };
  assert.deepEqual(profileSchema.parse(base).snsLinks, []);
  const update = createAccountSchema.parse({
    profile: base,
    self: ["impl", "focus"],
  });
  assert.equal(update.profile.snsLinks, undefined);
});
