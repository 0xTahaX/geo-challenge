"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createLocalStores } from "@/infrastructure/storage-local/local-stores";
import { createPinHasher } from "@/infrastructure/auth/pin-hasher";
import { messages } from "@/ui/messages";
import { StoresContext, type ClientStoresState } from "@/ui/stores-context";

const INITIAL_STATE: ClientStoresState = {
  stores: null,
  pinHasher: null,
  persistent: false,
  loading: true,
  error: null,
};

export function StoresProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(INITIAL_STATE);

  useEffect(() => {
    let active = true;
    let close: (() => Promise<void>) | undefined;
    void createLocalStores().then(
      (bundle) => {
        close = bundle.close;
        if (!active) {
          void bundle.close();
          return;
        }
        setState({
          stores: bundle.stores,
          pinHasher: createPinHasher(),
          persistent: bundle.persistent,
          loading: false,
          error: null,
        });
      },
      () => {
        if (active)
          setState({
            stores: null,
            pinHasher: null,
            persistent: false,
            loading: false,
            error: messages.storage.initializationError,
          });
      },
    );
    return () => {
      active = false;
      if (close) void close();
    };
  }, []);

  return (
    <StoresContext.Provider value={state}>
      {!state.loading && !state.error && !state.persistent ? (
        <div className="storage-warning" role="status">
          {messages.storage.notPersistent}
        </div>
      ) : null}
      {state.error ? (
        <div className="storage-error" role="alert">
          {state.error}
        </div>
      ) : null}
      {children}
    </StoresContext.Provider>
  );
}
