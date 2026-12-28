"use client";

import { useEffect, useRef } from "react";

// Client point 2.1: when a master row is added/changed/deleted, every open dropdown that lists
// masters must pick it up without a hard reload, in this tab and in the user's other tabs.
// Fired by MasterApiService after any successful write; screens subscribe with useMasterChanged.

const MASTER_CHANGED_EVENT = "hrms:master-changed";
const MASTER_CHANGED_CHANNEL = "hrms-master-changed";

let objChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  objChannel ??= new BroadcastChannel(MASTER_CHANGED_CHANNEL);
  return objChannel;
}

export function notifyMasterChanged(strPath: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(MASTER_CHANGED_EVENT, { detail: { strPath } }));
  try {
    getChannel()?.postMessage({ strPath });
  } catch {
    // Other tabs simply refresh on their next load.
  }
}

/** Calls fnReload (debounced) whenever a master is written in this tab or another tab. */
export function useMasterChanged(fnReload: () => void, blnEnabled = true) {
  const refReload = useRef(fnReload);
  refReload.current = fnReload;

  useEffect(() => {
    if (!blnEnabled || typeof window === "undefined") return undefined;
    let intTimer: number | undefined;
    const handle = () => {
      window.clearTimeout(intTimer);
      intTimer = window.setTimeout(() => refReload.current(), 400);
    };
    window.addEventListener(MASTER_CHANGED_EVENT, handle);
    const objLocalChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(MASTER_CHANGED_CHANNEL);
    objLocalChannel?.addEventListener("message", handle);
    return () => {
      window.clearTimeout(intTimer);
      window.removeEventListener(MASTER_CHANGED_EVENT, handle);
      objLocalChannel?.close();
    };
  }, [blnEnabled]);
}
