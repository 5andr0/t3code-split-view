import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { Navigate, useLocation, useNavigate } from "@tanstack/react-router";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { ComposerHandleContext, useComposerHandleContext } from "../composerHandleContext";
import { useGT } from "gt-react";
import {
  MAX_SPLIT_COLUMNS,
  MAX_SPLIT_ROWS,
  MIN_SPLIT_COLUMN_WEIGHT,
  SplitPaneContext,
  removeSplitPane,
  resetSplitSizes,
  resolveActiveSplitPaneId,
  setSplitColumnWeights,
  setSplitRowRatio,
  splitPaneNeighbor,
  splitPanes,
  syncSplitViewWithUrl,
  useSplitViewStore,
  type SplitColumn,
} from "../splitViewStore";
import { buildThreadRouteParams, type ThreadRouteTarget } from "../threadRoutes";
import { ThreadRouteView } from "./ThreadRouteView";
import { useSidebar } from "./ui/sidebar";

const DIVIDER = "6px";

/**
 * T3 Code Custom: the thread area, one pane or a grid of up to 4 columns of 1 or 2 panes.
 * Panes are flat, keyed children of one grid, so layout changes never remount a chat.
 */
export function SplitChatView(props: { target: ThreadRouteTarget; background: boolean }) {
  const { target, background } = props;
  const navigate = useNavigate();
  const { isMobile } = useSidebar();
  const state = useSplitViewStore();
  const sharedComposerRef = useComposerHandleContext();
  const gt = useGT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragSizes, setDragSizes] = useState<{
    weights: readonly number[];
    rowRatio: number;
  } | null>(null);

  const urlThreadRef = target.kind === "server" ? target.threadRef : null;
  const activePaneId = resolveActiveSplitPaneId(state, urlThreadRef);
  const columns: readonly SplitColumn[] = isMobile
    ? state.columns.flatMap((column) =>
        column.panes
          .filter((pane) => pane.id === activePaneId)
          .map((pane) => ({ ...column, panes: [pane] })),
      )
    : state.columns;
  const paneCount = columns.reduce((count, column) => count + column.panes.length, 0);
  const split = paneCount > 1;
  const stacked = columns.some((column) => column.panes.length > 1);
  const weights = dragSizes?.weights ?? columns.map((column) => column.weight);
  const rowRatio = dragSizes?.rowRatio ?? state.rowRatio;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the URL's thread into the persisted split store after navigation
  useEffect(() => {
    syncSplitViewWithUrl(urlThreadRef);
  }, [urlThreadRef]);

  const goToThread = (threadRef: ScopedThreadRef) =>
    navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });

  const closePane = (paneId: string) => {
    if (paneId !== activePaneId) {
      removeSplitPane(paneId);
      return;
    }
    const neighbor = splitPaneNeighbor(useSplitViewStore.getState(), paneId);
    if (!neighbor?.threadRef) return;
    // Move the URL first, so no pane ever shows the closing pane's thread.
    void goToThread(neighbor.threadRef).then(() => removeSplitPane(paneId));
  };

  const startResize = (
    event: ReactPointerEvent<HTMLDivElement>,
    resize: { kind: "column"; index: number } | { kind: "row" },
  ) => {
    const container = containerRef.current;
    if (!container || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const rect = container.getBoundingClientRect();
    const startWeights = columns.map((column) => column.weight);
    const totalWeight = startWeights.reduce((sum, weight) => sum + weight, 0);
    const pxPerWeight = (rect.width - (columns.length - 1) * 6) / totalWeight;
    const startX = event.clientX;
    let latest = { weights: startWeights, rowRatio: state.rowRatio };
    const onMove = (move: PointerEvent) => {
      if (resize.kind === "row") {
        latest = { ...latest, rowRatio: (move.clientY - rect.top) / rect.height };
      } else {
        const pair = startWeights[resize.index]! + startWeights[resize.index + 1]!;
        const left = Math.min(
          pair - MIN_SPLIT_COLUMN_WEIGHT,
          Math.max(
            MIN_SPLIT_COLUMN_WEIGHT,
            startWeights[resize.index]! + (move.clientX - startX) / pxPerWeight,
          ),
        );
        latest = {
          ...latest,
          weights: startWeights.map((weight, index) =>
            index === resize.index ? left : index === resize.index + 1 ? pair - left : weight,
          ),
        };
      }
      setDragSizes({
        weights: latest.weights,
        rowRatio: Math.min(0.8, Math.max(0.2, latest.rowRatio)),
      });
    };
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      if (resize.kind === "row") setSplitRowRatio(latest.rowRatio);
      else {
        setSplitColumnWeights(
          resize.index,
          latest.weights[resize.index]!,
          latest.weights[resize.index + 1]!,
        );
      }
      setDragSizes(null);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  };

  const children = columns.flatMap((column, columnIndex) => {
    const panes = column.panes.map((pane, rowIndex) => {
      const isActive = pane.id === activePaneId;
      const content = isActive ? (
        <ThreadRouteView
          target={target}
          background={background}
          fillParent
          onMissing={() => removeSplitPane(pane.id)}
        />
      ) : pane.threadRef ? (
        <ThreadRouteView
          target={{ kind: "server", threadRef: pane.threadRef }}
          background={background}
          fillParent
          secondary
          onMissing={() => removeSplitPane(pane.id)}
        />
      ) : null;
      return (
        <SplitPaneContext
          key={pane.id}
          value={
            split
              ? {
                  active: isActive,
                  onClose: () => closePane(pane.id),
                }
              : null
          }
        >
          <ComposerHandleContext value={isActive ? sharedComposerRef : null}>
            <div
              data-split-pane={pane.id}
              data-split-drop={!background && !isMobile && urlThreadRef ? "" : undefined}
              data-split-beside={columns.length < MAX_SPLIT_COLUMNS ? "" : undefined}
              data-split-stack={column.panes.length < MAX_SPLIT_ROWS ? "" : undefined}
              className="relative flex min-h-0 min-w-0 flex-col overflow-hidden"
              style={{
                gridColumn: columnIndex * 2 + 1,
                gridRow: column.panes.length > 1 ? (rowIndex === 0 ? 1 : 3) : "1 / -1",
              }}
              onPointerDownCapture={
                split && !isActive && !background && pane.threadRef
                  ? (event) => {
                      if ((event.target as HTMLElement).closest("[data-split-pane-close]")) return;
                      void goToThread(pane.threadRef!);
                    }
                  : undefined
              }
            >
              {content}
            </div>
          </ComposerHandleContext>
        </SplitPaneContext>
      );
    });
    const rowDivider =
      column.panes.length > 1 ? (
        <div
          key={`row-divider:${column.id}`}
          role="separator"
          aria-orientation="horizontal"
          aria-label={gt`Resize rows`}
          onPointerDown={(event) => startResize(event, { kind: "row" })}
          onDoubleClick={resetSplitSizes}
          className="group/split-divider flex cursor-row-resize items-center justify-center bg-background"
          style={{ gridColumn: columnIndex * 2 + 1, gridRow: 2 }}
        >
          <span className="h-0.5 w-8 rounded-full bg-border transition-colors group-hover/split-divider:bg-primary/60" />
        </div>
      ) : null;
    const columnDivider =
      columnIndex < columns.length - 1 ? (
        <div
          key={`column-divider:${column.id}`}
          role="separator"
          aria-orientation="vertical"
          aria-label={gt`Resize columns`}
          onPointerDown={(event) => startResize(event, { kind: "column", index: columnIndex })}
          onDoubleClick={resetSplitSizes}
          className="group/split-divider flex cursor-col-resize items-center justify-center bg-background"
          style={{ gridColumn: columnIndex * 2 + 2, gridRow: "1 / -1" }}
        >
          <span className="h-8 w-0.5 rounded-full bg-border transition-colors group-hover/split-divider:bg-primary/60" />
        </div>
      ) : null;
    return [...panes, rowDivider, columnDivider];
  });

  return (
    <div
      ref={containerRef}
      className="grid h-svh min-h-0 min-w-0 flex-1 md:h-dvh"
      style={{
        gridTemplateColumns: weights.map((weight) => `minmax(0, ${weight}fr)`).join(` ${DIVIDER} `),
        gridTemplateRows: stacked
          ? `minmax(0, ${rowRatio}fr) ${DIVIDER} minmax(0, ${1 - rowRatio}fr)`
          : "minmax(0, 1fr)",
      }}
    >
      {children}
    </div>
  );
}

/**
 * On "/", an open split goes back to its active pane's thread instead of letting the index
 * start a draft in that pane. A missing thread drops its pane, so this cannot loop.
 */
export function SplitViewIndexRedirect(props: { children: ReactNode }) {
  const state = useSplitViewStore();
  const { isMobile } = useSidebar();
  const atIndex = useLocation({ select: (location) => location.pathname === "/" });
  const panes = splitPanes(state);
  const activeThreadRef = panes.find((pane) => pane.id === state.activePaneId)?.threadRef ?? null;
  if (!atIndex || isMobile || panes.length <= 1 || activeThreadRef === null) {
    return props.children;
  }
  return (
    <Navigate
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(activeThreadRef)}
      replace
    />
  );
}
