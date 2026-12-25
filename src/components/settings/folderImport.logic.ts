import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { threadGroupName } from "@t3tools/client-runtime/state/thread-groups";
import { ProjectIconColor } from "@t3tools/contracts/project";
import { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import * as Schema from "effect/Schema";

const folders = Schema.Struct({
  folders: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      color: Schema.optionalKey(Schema.String),
    }),
  ),
  threadFolder: Schema.Record(Schema.String, Schema.String),
  threadOrder: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.String))),
});
const settings = Schema.Struct({ sidebarCustomFolders: folders });
const decode = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Union([Schema.Struct({ settings }), settings, folders])),
);
const isColor = Schema.is(ProjectIconColor);
const isGroup = Schema.is(ThreadGroup);

export function planFolderImport(raw: string, threads: readonly EnvironmentThreadShell[]) {
  const document = decode(raw);
  const source =
    "settings" in document
      ? document.settings.sidebarCustomFolders
      : "sidebarCustomFolders" in document
        ? document.sidebarCustomFolders
        : document;
  // Old folders only stored a thread ID. Never guess which of two machines owns it.
  const byId = new Map<string, EnvironmentThreadShell | null>();
  const existing = new Map<string, ThreadGroup>();
  for (const thread of threads) {
    byId.set(thread.id, byId.has(thread.id) ? null : thread);
    if (thread.group) existing.set(thread.group.id, thread.group);
  }
  const targets = new Map<string, ThreadGroup>();
  for (const folder of source.folders) {
    const name = threadGroupName(folder.name);
    const color = isColor(folder.color) ? folder.color : "green";
    const group = { id: folder.id, name, icon: { kind: "lucide", name: "folder", color } } as const;
    if (!isGroup(group) || targets.has(folder.id) || folder.id === "general") {
      throw new Error("Invalid legacy folder");
    }
    const current = existing.get(group.id);
    if (!current || current.name === name) targets.set(folder.id, current ?? group);
  }
  const members = new Map<string, EnvironmentThreadShell[]>();
  const assignments = Object.entries(source.threadFolder);
  for (const [id, folderId] of assignments) {
    const thread = byId.get(id);
    if (!thread || thread.group || thread.archivedAt || thread.deletedAt || !targets.has(folderId))
      continue;
    const list = members.get(folderId) ?? [];
    list.push(thread);
    members.set(folderId, list);
  }
  const changes = source.folders.flatMap(({ id }) => {
    const group = targets.get(id);
    if (!group) return [];
    const order = new Map(source.threadOrder?.[id]?.map((key, i) => [key, i]));
    return (members.get(id) ?? [])
      .sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1))
      .map((thread) => ({ thread, group }));
  });
  return { changes, skipped: assignments.length - changes.length };
}
