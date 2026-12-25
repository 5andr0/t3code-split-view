import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { T, useGT } from "gt-react";
import { useRef, useState } from "react";
import { readVisibleThreadShells } from "../../state/entities";
import { useEnvironmentsWithScope } from "../../state/session";
import { useSetThreadGroups } from "../ThreadGroupDialog";
import { Button } from "../ui/button";
import { useSettingsScope } from "./SettingsScopeContext";
import { planFolderImport } from "./folderImport.logic";

export function FolderImport() {
  const { scope, connectedEnvironments } = useSettingsScope();
  const permitted = useEnvironmentsWithScope(connectedEnvironments, AuthOrchestrationOperateScope);
  const eligible = connectedEnvironments
    .filter(
      (env) => env.serverConfig?.settings.threadGroupsEnabled && permitted.has(env.environmentId),
    )
    .map((env) => env.environmentId);
  if ((scope.kind !== "environment" && scope.kind !== "all") || eligible.length === 0) return null;
  return <ImportControls key={eligible.join(",")} environments={eligible} />;
}

function ImportControls({ environments }: { environments: readonly string[] }) {
  const gt = useGT();
  const input = useRef<HTMLInputElement>(null);
  const setGroups = useSetThreadGroups();
  const [preview, setPreview] = useState<ReturnType<typeof planFolderImport> | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const choose = async (file: File) => {
    setPreview(null);
    setStatus("");
    setBusy(true);
    try {
      const threads = readVisibleThreadShells().filter((t) =>
        environments.includes(t.environmentId),
      );
      setPreview(planFolderImport(await file.text(), threads));
    } catch {
      setStatus(gt`Choose the old client-settings.json containing sidebarCustomFolders.`);
    }
    setBusy(false);
  };
  const apply = async () => {
    if (!preview || busy) return;
    setBusy(true);
    let imported = 0;
    for (const change of preview.changes) {
      const failed = await setGroups([change]);
      if (failed.length > 0) break;
      imported++;
    }
    setStatus(gt`Imported ${{ imported }} of ${{ total: preview.changes.length }} threads.`);
    setPreview(null);
    setBusy(false);
  };
  return (
    <div className="mt-2 flex flex-col items-start gap-2 text-xs">
      <input
        type="file"
        accept=".json"
        hidden
        ref={input}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void choose(file);
        }}
      />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <T>Import custom folders…</T>
      </Button>
      {preview ? (
        <>
          <p>{gt`Ready to import ${{ count: preview.changes.length }}. Skipped ${{ skipped: preview.skipped }}.`}</p>
          <ul className="max-h-44 max-w-full overflow-auto">
            {preview.changes.map(({ group, thread }) => (
              <li key={thread.id} className="truncate">
                {thread.title} → {group.name}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy || preview.changes.length === 0}
              onClick={() => void apply()}
            >
              <T>Import groups</T>
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
              <T>Cancel</T>
            </Button>
          </div>
        </>
      ) : null}
      {status ? <span role="status">{status}</span> : null}
    </div>
  );
}
