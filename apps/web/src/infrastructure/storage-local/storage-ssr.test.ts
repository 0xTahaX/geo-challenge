import { describe, expect, it, vi } from "vitest";

describe("storage IndexedDB SSR boundary", () => {
  it("imports storage modules and renders StoresProvider on the server without reading indexedDB", async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "indexedDB",
    );
    let getterCalls = 0;
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      get() {
        getterCalls += 1;
        throw new Error(
          "indexedDB must not be read during module import or SSR",
        );
      },
    });

    try {
      vi.resetModules();
      const [
        { createElement },
        { renderToString },
        localStores,
        { StoresProvider },
      ] = await Promise.all([
        import("react"),
        import("react-dom/server"),
        import("./local-stores"),
        import("@/app/stores-provider"),
      ]);
      expect(getterCalls).toBe(0);
      expect(() =>
        renderToString(
          createElement(
            StoresProvider,
            null,
            createElement("span", null, "SSR"),
          ),
        ),
      ).not.toThrow();
      expect(getterCalls).toBe(0);

      Object.defineProperty(globalThis, "indexedDB", {
        configurable: true,
        get() {
          getterCalls += 1;
          return undefined;
        },
      });
      const fallback = await localStores.createLocalStores({
        databaseName: "ssr-boundary-test",
      });
      expect(getterCalls).toBe(1);
      expect(fallback.persistent).toBe(false);
      await fallback.close();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, "indexedDB", originalDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "indexedDB");
      }
      vi.resetModules();
    }
  });
});
