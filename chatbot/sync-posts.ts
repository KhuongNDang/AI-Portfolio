// Keeps a Dify knowledge base identical to the blog posts and project pages.
// Run by .github/workflows/sync-dify.yaml. Uses only what Node.js includes.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SECTIONS = ["posts", "projects"]; // folders below content/
const SITE_URL = "https://khuongndang.github.io/AI-Portfolio";
// Bump this when the chunk format or CHUNKING changes, so every post is sent again.
const FORMAT_VERSION = "1";
const SECTION_BREAK = "<<<section>>>";
const CHUNKING = {
  mode: "custom",
  rules: {
    pre_processing_rules: [
      { id: "remove_extra_spaces", enabled: true },
      { id: "remove_urls_emails", enabled: false },
    ],
    segmentation: { separator: SECTION_BREAK, max_tokens: 500, chunk_overlap: 50 },
  },
};

export interface Post {
  /** Path below content/, such as "posts/the-serve.md". */
  path: string;
  text: string;
  hash: string;
}

export interface DifyDocument {
  id: string;
  name: string;
  indexing_status: string;
}

export interface Plan {
  create: Post[];
  update: { id: string; post: Post }[];
  remove: DifyDocument[];
}

/** Turns one markdown file into the text Dify gets, or null if it is not published. */
export function toPost(file: string, markdown: string, now = new Date()): Post | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);
  if (!match) throw new Error(`${file}: expected front matter between --- lines`);
  const [, frontMatter, body] = match;
  const field = (name: string) =>
    new RegExp(`^${name}:\\s*(.+?)\\s*$`, "m").exec(frontMatter)?.[1].replace(/^(["'])(.*)\1$/, "$2");

  const title = field("title");
  if (!title) throw new Error(`${file}: the front matter has no title`);
  if (field("draft") === "true") return null;
  const date = field("date");
  if (date && new Date(date) > now) return null;

  const slug = file.replace(/\/index\.md$/, "").replace(/\.md$/, "");
  const url = `${SITE_URL}/${slug.toLowerCase()}/`;
  const [intro, ...sections] = body
    .replace(/\r\n/g, "\n")
    .replace(/\{\{[<%][\s\S]*?[%>]\}\}/g, "")
    .split(/^## +/m);

  // Every chunk carries the post's title and address, because Dify finds and
  // reads each chunk without the rest of the post.
  // The summary often is the only place that says what a page is about.
  const opening = [field("summary"), intro.trim()].filter(Boolean).join("\n\n");
  const chunks = [`# ${title}\n\n${opening}`];
  for (const section of sections) {
    const [heading, ...rest] = section.split("\n");
    // The source list has no answers in it and would only compete with real matches.
    if (heading.trim().toLowerCase() === "source") continue;
    chunks.push(`# ${title}: ${heading.trim()}\n\n${rest.join("\n").trim()}`);
  }
  const text = chunks.map((chunk) => `${chunk}\n\nPost: ${url}`).join(`\n\n${SECTION_BREAK}\n\n`);
  const hash = createHash("sha256").update(FORMAT_VERSION + text).digest("hex").slice(0, 8);
  return { path: file, text, hash };
}

/** The document name holds the content hash, so nothing else has to remember what was sent. */
export const documentName = (post: Post) => `${post.path} #${post.hash}`;

/** Compares the posts with what Dify has. Documents this script did not make are left alone. */
export function makePlan(posts: Post[], documents: DifyDocument[]): Plan {
  const plan: Plan = { create: [], update: [], remove: [] };
  const existing = new Map<string, DifyDocument>();
  for (const document of documents) {
    const name = /^((?:posts|projects)\/.+\.md) #[0-9a-f]{8}$/.exec(document.name);
    if (!name) continue;
    if (existing.has(name[1])) plan.remove.push(document);
    else existing.set(name[1], document);
  }
  for (const post of posts) {
    const document = existing.get(post.path);
    existing.delete(post.path);
    if (!document) plan.create.push(post);
    else if (document.name !== documentName(post) || document.indexing_status === "error")
      plan.update.push({ id: document.id, post });
  }
  plan.remove.push(...existing.values());
  return plan;
}

export async function readPosts(root = "."): Promise<Post[]> {
  const posts: Post[] = [];
  for (const section of SECTIONS) {
    const folder = path.join(root, "content", section);
    for (const name of (await readdir(folder, { recursive: true })).sort()) {
      if (!name.endsWith(".md") || path.basename(name) === "_index.md") continue;
      const file = `${section}/${name.split(path.sep).join("/")}`;
      const post = toPost(file, await readFile(path.join(folder, name), "utf8"));
      if (post) posts.push(post);
    }
  }
  return posts;
}

const sleep = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export class Dify {
  private base: string;
  private key: string;
  private pause: number;
  private lastWrite = 0;

  /** pause: seconds between changes. Dify's free plan allows 10 knowledge requests a minute. */
  constructor(datasetId: string, key: string, api = "https://api.dify.ai/v1", pause = 7) {
    this.base = `${api}/datasets/${datasetId}`;
    this.key = key;
    this.pause = pause;
  }

  private async request(method: string, route: string, body?: object): Promise<any> {
    for (let attempt = 1; ; attempt++) {
      if (method !== "GET") {
        await sleep(Math.max(0, this.pause - (Date.now() - this.lastWrite) / 1000));
        this.lastWrite = Date.now();
      }
      const response = await fetch(this.base + route, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();
      if (response.ok) return text ? JSON.parse(text) : undefined;
      const limited = response.status === 429 || (response.status === 403 && /rate limit/i.test(text));
      if (attempt < 3 && (limited || response.status === 503)) {
        console.log(`Dify asked to slow down (${response.status}). Waiting a minute.`);
        await sleep(this.pause * 9);
        continue;
      }
      throw new Error(`Dify answered ${response.status} to ${method} ${route}: ${text.slice(0, 500)}`);
    }
  }

  async listDocuments(): Promise<DifyDocument[]> {
    const documents: DifyDocument[] = [];
    for (let page = 1; ; page++) {
      const result = await this.request("GET", `/documents?limit=100&page=${page}`);
      documents.push(...result.data);
      if (!result.has_more) return documents;
    }
  }

  /** Dify rejects a new document that has no indexing_technique. */
  async create(post: Post, technique: string): Promise<string> {
    const result = await this.request("POST", "/document/create-by-text", {
      name: documentName(post),
      text: post.text,
      process_rule: CHUNKING,
      indexing_technique: technique,
      doc_form: "text_model",
    });
    return result.batch;
  }

  async update(id: string, post: Post): Promise<string> {
    const result = await this.request("POST", `/documents/${id}/update-by-text`, {
      name: documentName(post),
      text: post.text,
      process_rule: CHUNKING,
    });
    return result.batch;
  }

  async remove(id: string): Promise<void> {
    await this.request("DELETE", `/documents/${id}`);
  }

  async waitUntilIndexed(batch: string, name: string): Promise<void> {
    for (let attempt = 0; attempt < 60; attempt++) {
      const { data } = await this.request("GET", `/documents/${batch}/indexing-status`);
      const failed = data.find((item: any) => item.indexing_status === "error");
      if (failed) throw new Error(`Dify could not index ${name}: ${failed.error}`);
      if (data.length && data.every((item: any) => item.indexing_status === "completed")) return;
      await sleep(this.pause);
    }
    throw new Error(`Dify did not finish indexing ${name} in time`);
  }
}

export async function sync(posts: Post[], dify: Dify, technique: string): Promise<void> {
  // A wrong folder or a bad checkout must not empty the knowledge base.
  if (!posts.length) throw new Error(`No published posts found in content/`);
  const documents = await dify.listDocuments();
  const plan = makePlan(posts, documents);
  const batches: [string, string][] = [];

  for (const post of plan.create) {
    batches.push([await dify.create(post, technique), post.path]);
    console.log(`Added ${post.path}`);
  }
  for (const { id, post } of plan.update) {
    batches.push([await dify.update(id, post), post.path]);
    console.log(`Updated ${post.path}`);
  }
  for (const document of plan.remove) {
    await dify.remove(document.id);
    console.log(`Removed ${document.name}`);
  }
  for (const [batch, name] of batches) await dify.waitUntilIndexed(batch, name);

  const changed = batches.length + plan.remove.length;
  console.log(changed ? `Done: ${changed} changed, ${posts.length} posts in total.` : "Dify is already up to date.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DIFY_API_KEY, DIFY_DATASET_ID, DIFY_INDEXING } = process.env;
  if (!DIFY_API_KEY || !DIFY_DATASET_ID) throw new Error("Set DIFY_API_KEY and DIFY_DATASET_ID");
  await sync(await readPosts(), new Dify(DIFY_DATASET_ID, DIFY_API_KEY), DIFY_INDEXING || "high_quality");
}
