import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import { Dify, documentName, makePlan, sync, toPost, type Post } from "./sync-posts.ts";

const markdown = (body: string, extra = "") => `---\ntitle: "The serve"\n${extra}---\n\n${body}`;
const post = (name: string, body = "Hello"): Post => toPost(`posts/${name}.md`, markdown(body))!;

test("each section becomes a chunk with the title and the post's address", () => {
  const { text } = post("serve", "Intro.\n\n## Drop serve\n\nLet it fall.\n\n## Source\n\nA book.");
  const chunks = text.split("<<<section>>>").map((chunk) => chunk.trim());
  const url = "Post: https://khuongndang.github.io/AI-Portfolio/posts/serve/";
  assert.deepEqual(chunks, [
    `# The serve\n\nIntro.\n\n${url}`,
    `# The serve: Drop serve\n\nLet it fall.\n\n${url}`,
  ]);
});

test("a project page is sent with its own address", () => {
  const page = toPost("projects/del-regning/index.md", markdown("Hello", 'summary: "Splits a bill."\n'))!;
  assert.match(page.text, /# The serve\n\nSplits a bill\.\n\nHello/);
  assert.match(page.text, /AI-Portfolio\/projects\/del-regning\/$/);
  const old = { id: "1", name: documentName(page), indexing_status: "completed" };
  assert.deepEqual(makePlan([], [old]).remove, [old]);
});

test("drafts and future posts are left out", () => {
  assert.equal(toPost("posts/a.md", markdown("x", "draft: true\n")), null);
  assert.equal(toPost("posts/a.md", markdown("x", "date: 2030-01-01\n"), new Date("2026-12-27")), null);
});

test("a file without front matter is an error, not a silent skip", () => {
  assert.throws(() => toPost("posts/a.md", "Just text"), /front matter/);
});

test("the plan leaves documents alone that were added by hand", () => {
  const manual = { id: "1", name: "My notes.pdf", indexing_status: "completed" };
  assert.deepEqual(makePlan([], [manual]).remove, []);
});

test("a post that failed to index is sent again", () => {
  const failed = { id: "1", name: documentName(post("a")), indexing_status: "error" };
  assert.equal(makePlan([post("a")], [failed]).update.length, 1);
});

// A small stand-in for Dify's API, following the paths and answers in its docs.
let documents: { id: string; name: string; indexing_status: string }[] = [];
let calls: { route: string; body: any }[] = [];
let refuseNext = false;
let nextId = 1;
const server = createServer(async (request, response) => {
  let raw = "";
  for await (const part of request) raw += part;
  const body = raw ? JSON.parse(raw) : undefined;
  const route = `${request.method} ${request.url}`;
  const answer = (status: number, value?: object) =>
    response.writeHead(status).end(value && JSON.stringify(value));
  if (request.headers.authorization !== "Bearer key") return answer(401, { code: "unauthorized" });
  if (request.method !== "GET") {
    if (refuseNext) {
      refuseNext = false;
      return answer(403, { code: "forbidden", message: "knowledge base request rate limit reached" });
    }
    calls.push({ route, body });
  }
  if (route.startsWith("GET /datasets/kb/documents?")) {
    const page = Number(new URL(request.url!, "http://x").searchParams.get("page"));
    return answer(200, { data: documents.slice(page - 1, page), has_more: page < documents.length });
  }
  if (route.endsWith("/indexing-status")) return answer(200, { data: [{ indexing_status: "completed" }] });
  if (route === "POST /datasets/kb/document/create-by-text") {
    documents.push({ id: `d${nextId++}`, name: body.name, indexing_status: "completed" });
    return answer(200, { batch: "b" });
  }
  const id = /documents\/(\w+)/.exec(request.url!)![1];
  if (request.method === "DELETE") {
    documents = documents.filter((document) => document.id !== id);
    return answer(204);
  }
  documents.find((document) => document.id === id)!.name = body.name;
  return answer(200, { batch: "b" });
});
let dify: Dify;
before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  dify = new Dify("kb", "key", `http://127.0.0.1:${(server.address() as AddressInfo).port}`, 0.01);
});
after(() => server.close());
beforeEach(() => {
  documents = [];
  calls = [];
});

test("adds, updates and removes posts, and does nothing when nothing changed", async () => {
  await sync([post("a"), post("b")], dify, "high_quality");
  assert.equal(documents.length, 2);
  assert.equal(calls[0].body.indexing_technique, "high_quality");
  assert.equal(calls[1].body.indexing_technique, "high_quality");

  calls = [];
  await sync([post("a"), post("b")], dify, "high_quality");
  assert.deepEqual(calls, []);

  await sync([post("a", "Edited"), post("c")], dify, "high_quality");
  assert.deepEqual(
    documents.map((document) => document.name).sort(),
    [documentName(post("a", "Edited")), documentName(post("c"))],
  );
  assert.deepEqual(calls.map((call) => call.route), [
    "POST /datasets/kb/document/create-by-text",
    "POST /datasets/kb/documents/d1/update-by-text",
    "DELETE /datasets/kb/documents/d2",
  ]);
});

test("waits and tries again when Dify's rate limit is reached", async () => {
  refuseNext = true;
  await sync([post("a")], dify, "high_quality");
  assert.equal(documents.length, 1);
});

test("refuses to empty the knowledge base when no posts are found", async () => {
  await assert.rejects(sync([], dify, "high_quality"), /No published posts/);
});

test("a wrong key stops the sync with Dify's own message", async () => {
  const { port } = server.address() as AddressInfo;
  await assert.rejects(new Dify("kb", "wrong", `http://127.0.0.1:${port}`, 0).listDocuments(), /401.*unauthorized/);
});
