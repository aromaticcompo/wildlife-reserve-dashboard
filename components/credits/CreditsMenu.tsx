"use client";

import { useEffect, useRef, useState } from "react";

export const ABHIRAM_LINKEDIN = "";
export const HAFIZA_LINKEDIN = "";

type CreditLink = {
  label: string;
  ariaLabel: string;
  href: string;
};

type Person = {
  name: string;
  role: string;
  links: CreditLink[];
};

const PEOPLE: Person[] = [
  {
    name: "Abhiram Tapoonidhi",
    role: "Front-end & back-end development, testing",
    links: [
      {
        label: "GitHub",
        ariaLabel: "Abhiram Tapoonidhi on GitHub",
        href: "https://github.com/aromaticcompo",
      },
      ...(ABHIRAM_LINKEDIN
        ? [
            {
              label: "LinkedIn",
              ariaLabel: "Abhiram Tapoonidhi on LinkedIn",
              href: ABHIRAM_LINKEDIN,
            },
          ]
        : []),
    ],
  },
  {
    name: "Syeda Siddique Hafiza",
    role: "UI theme design, presentation lead, testing",
    links: [
      ...(HAFIZA_LINKEDIN
        ? [
            {
              label: "LinkedIn",
              ariaLabel: "Syeda Siddique Hafiza on LinkedIn",
              href: HAFIZA_LINKEDIN,
            },
          ]
        : []),
    ],
  },
];

export function CreditsMenu() {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && wrapperRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Credits"
        aria-expanded={open}
        aria-controls="credits-card"
        onClick={() => setOpen((value) => !value)}
        className="-my-2 grid size-11 shrink-0 place-items-center text-ochre-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre-200"
      >
        <svg
          viewBox="0 0 24 24"
          width={20}
          height={20}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </svg>
      </button>
      {open && (
        <div
          id="credits-card"
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2.5rem)] whitespace-normal border border-rule border-t-4 border-t-forest-900 bg-panel p-4 text-left text-sm text-text shadow"
        >
          <h2 className="font-semibold text-forest-900">Credits</h2>
          <ul className="mt-3 space-y-3">
            {PEOPLE.map((person) => (
              <li key={person.name} className="space-y-0.5">
                <div className="font-semibold text-forest-900">{person.name}</div>
                <div className="text-muted">{person.role}</div>
                {person.links.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-0.5">
                    {person.links.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={link.ariaLabel}
                        className="font-semibold text-forest-800 underline focus-visible:outline-forest-700"
                      >
                        {link.label}
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
