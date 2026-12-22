import assert from "node:assert/strict";
import { after, test } from "node:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CreditsMenu } from "./CreditsMenu";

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
  assert.ok(screen.getByText("Syeda Siddiqa E Hafiza"));
  assert.ok(screen.getByText("UI theme design, presentation lead, testing"));

  const github = screen.getByRole("link", { name: "Abhiram Tapoonidhi on GitHub" });
  assert.equal(github.getAttribute("href"), "https://github.com/aromaticcompo");
  assert.equal(github.getAttribute("target"), "_blank");
  assert.equal(github.getAttribute("rel"), "noopener noreferrer");

  fireEvent.click(button);
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(document.getElementById("credits-card"), null);
});

test("2. Each person's LinkedIn link points to their own profile and opens safely in a new tab", (t) => {
  t.after(() => {
    cleanup();
  });

  render(<CreditsMenu />);
  fireEvent.click(screen.getByRole("button", { name: "Credits" }));

  const profiles = [
    [
      "Abhiram Tapoonidhi on LinkedIn",
      "https://www.linkedin.com/in/abhiram-tapoonidhi-548552325/",
    ],
    [
      "Syeda Siddiqa E Hafiza on LinkedIn",
      "https://www.linkedin.com/in/syeda-siddiqa-e-hafiza-a62446437/",
    ],
  ];
  for (const [name, href] of profiles) {
    const link = screen.getByRole("link", { name });
    assert.equal(link.getAttribute("href"), href);
    assert.equal(link.getAttribute("target"), "_blank");
    assert.equal(link.getAttribute("rel"), "noopener noreferrer");
  }
  assert.equal(screen.getAllByRole("link").length, 3);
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
