"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { choose, pageView, preference, subscribe, trackBookingClick } from "@/lib/analytics";
import { Button } from "@/components/ui/Button";

const serverPreference = () => "off" as const;

export function AnalyticsConsent({ slugs }: { slugs: string[] }) {
  const choice = useSyncExternalStore(subscribe, preference, serverPreference);
  const pathname = usePathname();
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (choice === "off") return;
    pageView(pathname, slugs);
    if (choice !== "allow") return;
    document.addEventListener("click", trackBookingClick);
    return () => document.removeEventListener("click", trackBookingClick);
  }, [choice, pathname, slugs]);

  useEffect(() => {
    if (editing) panel.current?.focus({ preventScroll: true });
  }, [editing]);

  if (choice === "off") return null;
  const open = choice === "pending" || editing;

  function close() {
    if (editing) trigger.current?.focus({ preventScroll: true });
    setEditing(false);
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? "analytics-options" : undefined}
        className="min-h-11 px-2 text-sm text-[var(--section-dark-text-muted)] underline underline-offset-4 focus-visible:outline-2"
        onClick={() => setEditing(true)}
      >
        Analytics settings
      </button>
      {open && (
        <section
          id="analytics-options"
          ref={panel}
          tabIndex={-1}
          aria-label="Analytics cookies"
          onKeyDown={event => {
            if (event.key === "Escape") {
              if (choice === "pending") choose("decline");
              close();
            }
          }}
          className="[--foreground:#0F1F1D] [--background-subtle:#F4F9F7] [--border:#64748B] [--color-focus-ring:#0D5C63] fixed inset-x-3 bottom-3 z-40 max-h-[70dvh] overflow-auto rounded-2xl border border-gray-200 bg-white p-5 text-left text-sm leading-relaxed text-gray-900 shadow-xl sm:left-5 sm:right-auto sm:max-w-sm"
        >
          <p className="font-display font-semibold text-[#0D5C63]">
            Analytics cookies{choice === "allow" ? " are on" : " are off"}
          </p>
          <p className="mt-1">
            May we use Google Analytics to measure page visits, demo link clicks and successful inquiries? You can change this in the footer.{" "}
            <Link href="/privacy#cookies" className="underline underline-offset-2">Privacy policy</Link>
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" variant="secondary" className="min-h-11 flex-1 border-gray-500 whitespace-nowrap"
              onClick={() => { choose("decline"); close(); }}>
              {choice === "allow" ? "Turn off" : "Decline"}
            </Button>
            <Button type="button" variant="secondary" className="min-h-11 flex-1 border-gray-500 whitespace-nowrap"
              onClick={() => { choose("allow"); close(); }}>
              {choice === "allow" ? "Keep on" : "Allow"}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
