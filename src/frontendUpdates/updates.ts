import { create } from "zustand";
import {
  activate,
  checkUpdate,
  currentBuild,
  picker,
  repository,
  stageUpdate,
  verifyFolder,
  type Backup,
  type Update,
  type WritableDirectory,
} from "./installer";

const prefix = "split-view:" + repository + ":";
export const supported = Boolean(
  repository &&
  currentBuild &&
  typeof window !== "undefined" &&
  window.desktopBridge?.isCustomFrontend?.(),
);
type State = {
  checks: boolean;
  automatic: boolean;
  previous: Backup | null;
  available: Update | null;
  status:
    | "idle"
    | "checking"
    | "current"
    | "missing"
    | "available"
    | "installing"
    | "failed"
    | "folder"
    | "reloading"
    | "offline";
};
const key = prefix + currentBuild;
function previousBuild(): Backup | null {
  const saved = localStorage.getItem(key);
  if (!saved) return null;
  try {
    return JSON.parse(saved) as Backup;
  } catch {
    return null;
  }
}
export const useFrontendUpdates = create<State>(() => ({
  checks: supported && localStorage.getItem(prefix + "checks") !== "off",
  automatic: supported && localStorage.getItem(prefix + "automatic") === "on",
  previous: supported ? previousBuild() : null,
  available: null,
  status: "idle",
}));
const state = useFrontendUpdates.getState;
const set = useFrontendUpdates.setState;
export function busy(status: State["status"]) {
  return status === "checking" || status === "installing" || status === "reloading";
}

async function folderPermission(
  folder?: WritableDirectory | null,
): Promise<WritableDirectory | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("split-view-folders", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("folders");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    const tx = db.transaction("folders", folder === undefined ? "readonly" : "readwrite");
    const store = tx.objectStore("folders");
    const request = folder === undefined ? store.get(repository) : undefined;
    if (folder === null) store.delete(repository);
    else if (folder) store.put(folder, repository);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    return request?.result as WritableDirectory | undefined;
  } finally {
    db.close();
  }
}

export function toggleChecks(checks: boolean) {
  localStorage.setItem(prefix + "checks", checks ? "on" : "off");
  set({ checks });
  if (!checks) void toggleAutomatic(false);
}

async function selectFolder() {
  const choose = picker();
  if (!choose) throw new Error("Directory picker unavailable");
  const folder = await choose.call(window, { id: "split-view", mode: "readwrite" });
  await verifyFolder(folder, currentBuild);
  return folder;
}

export async function toggleAutomatic(enabled: boolean) {
  if (!enabled) {
    localStorage.removeItem(prefix + "automatic");
    set({ automatic: false });
    await folderPermission(null).catch(() => undefined);
    return;
  }
  try {
    const folder = await selectFolder();
    await folderPermission(folder);
    localStorage.setItem(prefix + "automatic", "on");
    set({ automatic: true, status: "idle" });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) set({ status: "folder" });
  }
}

export async function install(rollback = false, automatic = false) {
  const { available, previous, status } = state();
  if (!supported || busy(status) || (rollback ? !previous : !available)) return;
  set({ status: "installing" });
  let verified = false;
  try {
    const remembered = state().automatic && !rollback;
    const root = remembered ? await folderPermission() : await selectFolder();
    if (!root) throw new Error("Select the folder again");
    if (remembered) {
      const options = { mode: "readwrite" } as const;
      // Electron can restore the handle without its write grant after a restart.
      // Only a deliberate update click can renew it.
      const permission = automatic
        ? await root.queryPermission(options)
        : await root.requestPermission(options);
      if (permission === "prompt" && automatic) {
        set({ status: "available" });
        return;
      }
      if (permission !== "granted") throw new Error("Folder access denied");
    }
    const from = await verifyFolder(root, currentBuild);
    verified = true;
    await navigator.locks.request("split-view:install", async () => {
      if (
        !rollback &&
        available?.version !== (await window.desktopBridge?.getUpdateState())?.currentVersion
      )
        throw new Error("Desktop version changed");
      const next = rollback ? previous! : await stageUpdate(root, available!);
      if (automatic && (!state().automatic || !state().checks)) {
        set({ status: "available" });
        return;
      }
      if (rollback) await toggleAutomatic(false);
      localStorage.setItem(prefix + next.build, JSON.stringify(from));
      await activate(root, from, next);
      set({ status: "reloading" });
    });
  } catch (error) {
    if (!rollback && state().automatic && !verified) await toggleAutomatic(false);
    set({
      status:
        error instanceof DOMException && error.name === "AbortError"
          ? status
          : verified
            ? "failed"
            : "folder",
    });
  }
}

export async function check(version: string, onStartup = false) {
  if (!supported || busy(state().status)) return;
  set({ status: "checking", available: null });
  try {
    const update = await checkUpdate(version);
    if (!update) {
      set({ status: "missing" });
      return;
    }
    if (
      update.build === currentBuild ||
      (currentBuild.startsWith(version + "-") &&
        Number(currentBuild.split("-").at(-1)) >= Number(update.build.split("-").at(-1)))
    ) {
      set({ status: "current" });
      return;
    }
    set({ status: "available", available: update });
    if (onStartup && state().automatic && state().checks) await install(false, true);
    return state().available;
  } catch {
    set({ status: "offline" });
    return;
  }
}
