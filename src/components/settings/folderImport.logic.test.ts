import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { makeThreadFixture } from "../../test-fixtures";
import { describe, expect, it } from "vite-plus/test";

import { planFolderImport } from "./folderImport.logic";

describe("legacy folder import", () => {
  it("only assigns unambiguous ungrouped threads and skips them on the next import", () => {
    const raw = JSON.stringify({
      settings: {
        sidebarCustomFolders: {
          folders: [{ id: "work", name: "Work", color: "purple" }],
          threadFolder: {
            one: "work",
            two: "work",
            collision: "work",
            already: "work",
            missing: "work",
          },
          threadOrder: { work: ["two", "one"] },
        },
      },
    });
    const thread = (id: string, environment = "local") =>
      makeThreadFixture({ id: ThreadId.make(id), environmentId: EnvironmentId.make(environment) });
    const threads = [
      thread("one"),
      thread("two"),
      thread("collision"),
      thread("collision", "remote"),
      { ...thread("already"), group: { id: "other", name: "Other" } },
    ];
    const { changes, skipped } = planFolderImport(raw, threads);
    expect(skipped).toBe(3);
    expect(changes.map(({ thread }) => thread.id)).toEqual(["two", "one"]);
    expect(changes[0]?.group).toEqual({
      id: "work",
      name: "Work",
      icon: { kind: "lucide", name: "folder", color: "purple" },
    });
    const moved = changes.map(({ thread, group }) => ({ ...thread, group }));
    expect(planFolderImport(raw, moved).changes).toEqual([]);
  });
});
