import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import { managedUpdatesDenial } from "@t3tools/client-runtime/contract-labels";
import { usePrimaryManagedPolicy } from "../state/managedPolicy";
import { useDesktopUpdateState } from "../state/desktopUpdate";
import { toastManager } from "../components/ui/toast";
import { check, install, supported, useFrontendUpdates } from "./updates";

export function FrontendUpdateMonitor() {
  const version = useDesktopUpdateState()?.currentVersion;
  const enabled = useFrontendUpdates((s) => s.checks);
  const started = useRef(false);
  const navigate = useNavigate();
  const gt = useGT();
  const denied = managedUpdatesDenial(usePrimaryManagedPolicy(), useMessages());
  const title = gt`Split View update available`;
  const review = gt`Review`;
  const update = gt`Update and reload`;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- check the GitHub feed on startup and while a desktop build is awaiting publication
  useEffect(() => {
    if (!supported || !enabled || !version || denied !== undefined) return;
    let active = true;
    const run = async () => {
      const startup = !started.current;
      started.current = true;
      const available = await check(version, startup);
      const current = useFrontendUpdates.getState();
      if (active && available && current.status !== "reloading") {
        const resume = current.automatic && current.status === "available";
        toastManager.add({
          id: "split-view-update",
          type: "info",
          title,
          description: available.build,
          actionProps: {
            children: resume ? update : review,
            onClick: () => {
              if (resume && useFrontendUpdates.getState().available?.build === available.build) {
                void install();
              }
              void navigate({ to: "/settings/about" });
            },
          },
        });
      }
    };
    const first = window.setTimeout(() => void run(), 1000);
    const interval = window.setInterval(() => void run(), 60 * 60 * 1000);
    return () => {
      active = false;
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [enabled, version, denied, title, review, update, navigate]);
  return null;
}
