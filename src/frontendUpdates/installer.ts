import type JSZip from "jszip";

// Pin the publisher in the trusted build. A feed cannot redirect the next update.
export const repository = String(import.meta.env.VITE_SPLIT_REPOSITORY ?? "");
export const currentBuild =
  import.meta.env.BASE_URL.match(/^\/split-builds\/([^/]+)\/$/)?.[1] ?? "";
const versionPattern = /^\d+\.\d+\.\d+(?:-nightly\.\d+\.\d+)?$/;
const buildPattern = /^\d+\.\d+\.\d+(?:-nightly\.\d+\.\d+)?-\d+$/;
const hashPattern = /^[a-f0-9]{64}$/;
export type Update = { version: string; build: string; app: string; media: string };
export type Backup = { build: string; index: string; epub: string };
export type WritableDirectory = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
};
type Picker = (options: { mode: "readwrite"; id: string }) => Promise<WritableDirectory>;
export function picker() {
  return (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker;
}

function source(version: string) {
  if (!versionPattern.test(version) || !/^[\w-]+\/[\w.-]+$/.test(repository))
    throw new Error("Invalid update source");
  return `https://raw.githubusercontent.com/${repository}/refs/heads/build-v${version}/`;
}

export function parseUpdate(version: string, value: unknown): Update {
  if (
    !versionPattern.test(version) ||
    !value ||
    typeof value !== "object" ||
    !("version" in value) ||
    value.version !== version ||
    !("build" in value) ||
    typeof value.build !== "string" ||
    !buildPattern.test(value.build) ||
    !value.build.startsWith(version + "-") ||
    !("app" in value) ||
    typeof value.app !== "string" ||
    !hashPattern.test(value.app) ||
    !("media" in value) ||
    typeof value.media !== "string" ||
    !hashPattern.test(value.media)
  ) {
    throw new Error("Invalid frontend manifest");
  }
  return { version, build: value.build, app: value.app, media: value.media };
}

function download(url: string) {
  return fetch(url, {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(180_000),
  });
}

export async function checkUpdate(version: string) {
  const response = await download(source(version) + "manifest.json");
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Update service unavailable");
  return parseUpdate(version, await response.json());
}

async function sha256(data: ArrayBuffer | string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    typeof data === "string" ? new TextEncoder().encode(data) : data,
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function assetPath(path: string) {
  const parts = path.split("/");
  if (
    !parts.every(
      (part) =>
        /^[\w.-]+$/.test(part) &&
        !part.endsWith(".") &&
        !/^(?:con|nul|aux|prn|com\d|lpt\d)(?:\.|$)/i.test(part),
    ) ||
    (!["assets", ".well-known"].includes(parts[0]!) && parts.length > 1) ||
    path.length > 240 ||
    parts.length > 6
  )
    throw new Error("Unsafe asset path");
  return parts;
}

async function read(dir: FileSystemDirectoryHandle, name: string) {
  return (await (await dir.getFileHandle(name)).getFile()).text();
}

async function write(dir: FileSystemDirectoryHandle, name: string, data: string | ArrayBuffer) {
  const file = await dir.getFileHandle(name, { create: true });
  const stream = await file.createWritable();
  try {
    await stream.write(data);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
}

async function unpack(dir: FileSystemDirectoryHandle, zip: JSZip) {
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  const seen = new Set<string>();
  for (const entry of entries) {
    assetPath(entry.name);
    const lower = entry.name.toLowerCase();
    if (entry.unsafeOriginalName !== entry.name || seen.has(lower))
      throw new Error("Invalid archive entry");
    seen.add(lower);
  }
  let cursor = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (cursor < entries.length) {
        const file = entries[cursor++]!;
        const parts = assetPath(file.name);
        const name = parts.pop()!;
        let target = dir;
        for (const part of parts) target = await target.getDirectoryHandle(part, { create: true });
        await write(target, name, await file.async("arraybuffer"));
      }
    }),
  );
}

export async function stageUpdate(root: FileSystemDirectoryHandle, update: Update) {
  const { default: Zip } = await import("jszip");
  const builds = await root.getDirectoryHandle("split-builds", { create: true });
  const target = await builds.getDirectoryHandle(update.build, { create: true });
  for (const group of ["app", "media"] as const) {
    const response = await download(source(update.version) + group + ".zip");
    if (!response.ok) throw new Error("Download failed");
    const bytes = await response.arrayBuffer();
    if ((await sha256(bytes)) !== update[group]) throw new Error("Invalid download digest");
    await unpack(target, await Zip.loadAsync(bytes));
  }
  return snapshot(root, update.build);
}

async function entries(root: FileSystemDirectoryHandle, build: string) {
  if (!buildPattern.test(build)) throw new Error("Invalid build");
  const target = await (await root.getDirectoryHandle("split-builds")).getDirectoryHandle(build);
  const index = await read(target, "index.html");
  const epub = await read(target, "epub-preview.html");
  const assets = await target.getDirectoryHandle("assets");
  for (const html of [index, epub]) {
    const base = `/split-builds/${build}/assets/`;
    const paths = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g), (m) => m[1]!).filter(
      (path) => path.startsWith(base),
    );
    if (!paths.some((path) => path.endsWith(".js"))) throw new Error("Missing entry point");
    await Promise.all(paths.map((path) => assets.getFileHandle(path.slice(base.length))));
  }
  return { index, epub };
}

async function snapshot(root: FileSystemDirectoryHandle, build: string): Promise<Backup> {
  const { index, epub } = await entries(root, build);
  return { build, index: await sha256(index), epub: await sha256(epub) };
}

export async function verifyFolder(root: FileSystemDirectoryHandle, build: string) {
  const current = await snapshot(root, build);
  const actual = await read(root, "index.html");
  if (
    (await sha256(actual)) !== current.index ||
    (await (await fetch("/index.html", { cache: "no-store" })).text()) !== actual
  )
    throw new Error("Wrong frontend folder");
  return current;
}

// T3 watches the root index. Closing its writable stream commits the switch and triggers reload.
export async function activate(root: FileSystemDirectoryHandle, from: Backup, to: Backup) {
  const { index, epub } = await entries(root, to.build);
  if (
    (await sha256(index)) !== to.index ||
    (await sha256(epub)) !== to.epub ||
    from.build === to.build
  )
    throw new Error("Build changed");
  const previous = await read(root, "epub-preview.html");
  if ((await sha256(await read(root, "index.html"))) !== from.index)
    throw new Error("Frontend changed");
  await write(root, "epub-preview.html", epub);
  try {
    await write(root, "index.html", index);
  } catch (error) {
    await write(root, "epub-preview.html", previous);
    throw error;
  }
}
