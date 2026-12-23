import { useGT } from "gt-react";
import { SettingsRow } from "../components/settings/settingsLayout";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { currentBuild, picker, repository } from "./installer";
import {
  busy,
  check,
  install,
  supported,
  toggleChecks,
  toggleAutomatic,
  useFrontendUpdates,
} from "./updates";

export function FrontendUpdateSettings({ version }: { version: string }) {
  const gt = useGT();
  const { status, available, previous, automatic, checks } = useFrontendUpdates();
  if (!supported) return null;
  const working = busy(status);
  const messages = {
    idle: "",
    checking: gt`Checking…`,
    current: gt`Up to Date`,
    missing: gt`No matching frontend build is published yet.`,
    available: automatic
      ? gt`Split View update available`
      : gt`Select the current frontend folder to install and reload. Save drafts first.`,
    folder: gt`Select the folder containing the running frontend’s index.html.`,
    failed: gt`Update failed. The current frontend is still active.`,
    installing: gt`Installing…`,
    reloading: gt`Reloading…`,
    offline: gt`Could not check for updates`,
  };
  return (
    <>
      <SettingsRow
        // oxlint-disable-next-line t3code/no-untranslated-copy -- name of the independently distributed frontend
        title="Split View"
        description={
          <>
            {currentBuild} · {repository}
          </>
        }
        status={
          <span role="status">
            {!picker() ? gt`Folder access is unavailable in this app.` : messages[status]}{" "}
            {available?.build}
          </span>
        }
        control={
          <div className="flex flex-wrap gap-2">
            {previous && (
              <Button
                variant="outline"
                size="sm"
                disabled={working || !picker()}
                title={previous.build}
                onClick={() => void install(true)}
              >{gt`Roll back`}</Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => void check(version)}
            >{gt`Check for Updates`}</Button>
            {available && (
              <Button
                size="sm"
                disabled={working || !picker()}
                onClick={() => void install()}
              >{gt`Update and reload`}</Button>
            )}
          </div>
        }
      />
      <SettingsRow
        title={gt`Check for Split View updates automatically`}
        control={
          <Switch
            checked={checks}
            disabled={working}
            aria-label={gt`Check for Split View updates automatically`}
            onCheckedChange={toggleChecks}
          />
        }
      />
      {checks && picker() && (
        <SettingsRow
          title={gt`Install at startup`}
          description={gt`Choose the frontend folder to allow automatic updates. The window will reload when an update is installed.`}
          control={
            <Switch
              checked={automatic}
              disabled={working}
              aria-label={gt`Install at startup`}
              onCheckedChange={(value) => void toggleAutomatic(value)}
            />
          }
        />
      )}
    </>
  );
}
