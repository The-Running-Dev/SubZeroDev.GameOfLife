import { expect, it } from "vitest";

import { MemorySaveStorage } from "../src/platform/memory.js";
import { storageSuite } from "./storage-suite.js";

it("S34.1: the memory storage keeps the storage contract", async () => {
  expect(await storageSuite(new MemorySaveStorage())).toEqual([]);
});
