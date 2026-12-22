import assert from "node:assert/strict";
import { after, test } from "node:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ABHIRAM_LINKEDIN, CreditsMenu, HAFIZA_LINKEDIN } from "./CreditsMenu";

after(() => {
  cleanup();
});

test("1. Closed by default with aria-expanded=false and opens on click with names and GitHub link", (t) => {
  t.after(() => {
    cleanup();
  });

  render(<CreditsMenu />);

  const button = screen.getByRole("button", { name: "Credits" });
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(button.getAttribute("aria-controls"), "credits-card");
  assert.equal(document.getElementById("credits-card"), null);
  assert.equal(screen.queryByText("Abhiram Tapoonidhi"), null);

  fireEvent.click(button);

  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.ok(document.getElementById("credits-card"));
  assert.ok(screen.getByRole("heading", { name: "Credits" }));
  assert.ok(screen.getByText("Abhiram Tapoonidhi"));
  assert.ok(screen.getByText("Front-end & back-end development, testing"));
  assert.ok(screen.getByText("Syeda Siddique Hafiza"));
  assert.ok(screen.getByText("UI theme design, presentation lead, testing"));

  const github = screen.getByRole("link", { name: "Abhiram Tapoonidhi on GitHub" });
  assert.equal(github.getAttribute("href"), "https://github.com/aromaticcompo");
  assert.equal(github.getAttribute("target"), "_blank");
  assert.equal(github.getAttribute("rel"), "noopener noreferrer");

  fireEvent.click(button);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(document.getElementById("credits-card"), null);
});

test("2. LinkedIn links are not rendered while their constants are empty", (t) => {
  t.after(() => {
    cleanup();
  });

  assert.equal(ABHIRAM_LINKEDIN, "");
  assert.equal(HAFIZA_LINKEDIN, "");

  render(<CreditsMenu />);
  fireEvent.click(screen.getByRole("button", { name: "Credits" }));

  assert.equal(screen.queryByRole("link", { name: /linkedin/i }), null);
  assert.equal(screen.queryByText(/linkedin/i), null);
  assert.equal(screen.getAllByRole("link").length, 1);
});

test("3. Escape closes the open card and returns focus to the Credits button", (t) => {
  t.after(() => {
    cleanup();
  });

  render(<CreditsMenu />);

  const button = screen.getByRole("button", { name: "Credits" });
  fireEvent.click(button);

  const github = screen.getByRole("link", { name: "Abhiram Tapoonidhi on GitHub" });
  act(() => {
    github.focus();
  });
  assert.equal(document.activeElement, github);

  fireEvent.keyDown(document, { key: "Escape" });

  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(document.getElementById("credits-card"), null);
  assert.equal(document.activeElement, button);
});

test("4. Pointerdown inside keeps the card open and pointerdown outside closes it", (t) => {
  t.after(() => {
    cleanup();
  });

  render(
    <div>
      <button type="button">Outside control</button>
      <CreditsMenu />
    </div>,
  );

  const button = screen.getByRole("button", { name: "Credits" });
  fireEvent.click(button);
  assert.equal(button.getAttribute("aria-expanded"), "true");

  fireEvent.pointerDown(screen.getByRole("heading", { name: "Credits" }));
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.ok(document.getElementById("credits-card"));

  fireEvent.pointerDown(screen.getByRole("link", { name: "Abhiram Tapoonidhi on GitHub" }));
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.ok(document.getElementById("credits-card"));

  fireEvent.pointerDown(screen.getByRole("button", { name: "Outside control" }));
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(document.getElementById("credits-card"), null);
});
