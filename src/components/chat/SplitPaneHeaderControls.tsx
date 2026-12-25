import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { use } from "react";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SplitPaneContext } from "../../splitViewStore";
import { Button } from "../ui/button";

export interface SplitPaneHeaderProps {
  group?: ThreadGroup | null | undefined;
}

export function SplitPaneHeaderControls({ group }: SplitPaneHeaderProps) {
  const gt = useGT();
  const splitPane = use(SplitPaneContext);
  if (splitPane === null) return null;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {group ? (
        <span className="hidden max-w-32 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground @sm/chat-header:inline-flex">
          {group.icon ? <ThreadGroupIcon icon={group.icon} className="size-3 shrink-0" /> : null}
          <span className="truncate">{group.name}</span>
        </span>
      ) : null}
      <SharedTooltipTrigger
        render={
          <Button
            data-split-pane-close
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`Close split pane`}
            onClick={splitPane.onClose}
          />
        }
        label={gt`Close split pane`}
        side="bottom"
      >
        <XIcon aria-hidden />
      </SharedTooltipTrigger>
    </span>
  );
}
