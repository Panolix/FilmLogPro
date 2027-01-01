// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DevLogScreen from "./DevLogScreen";
import { useStore } from "../../store";

const shotRoll = {
  id: "r1",
  number: 1,
  stockRef: "trix400",
  stockName: "Kodak Tri-X 400",
  ei: 400,
  format: "135",
  dateLoaded: "2026-01-01",
  status: "shot" as const,
  pushStops: 0,
  frames: [],
};

function dropdownTrigger(): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>(".csd-trigger");
}

beforeEach(() => {
  useStore.setState({
    rolls: [shotRoll],
    sessions: [],
    chemistry: null,
    gear: null,
    lang: "en",
  });
});

afterEach(cleanup);

describe("DevLogScreen session modal", () => {
  it("unchecks a picked roll without crashing and renders one submit label", () => {
    const { container } = render(<DevLogScreen />);
    fireEvent.click(screen.getByRole("button", { name: /New session/ }));

    const sessionRoll = container.querySelector(".session-roll") as HTMLElement;
    expect(sessionRoll).not.toBeNull();

    fireEvent.click(sessionRoll);
    expect(dropdownTrigger()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Log session (1 roll)" })).not.toBeNull();

    // Unchecking removes the verdict dropdown from inside the persistent row.
    fireEvent.click(sessionRoll);
    expect(dropdownTrigger()).toBeNull();
    const submit = screen.getByRole("button", { name: "Log session (0 rolls)" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("keeps the parent modal open when Escape closes the verdict dropdown", () => {
    const { container } = render(<DevLogScreen />);
    fireEvent.click(screen.getByRole("button", { name: /New session/ }));
    const sessionRoll = container.querySelector(".session-roll") as HTMLElement;

    fireEvent.click(sessionRoll);
    const trigger = dropdownTrigger() as HTMLButtonElement;
    fireEvent.click(trigger);
    const option = screen.getByRole("option", { name: /spot-on/ });
    fireEvent.keyDown(option, { key: "Escape" });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("picks rolls and verdicts by keyboard without unchecking the row", () => {
    const { container } = render(<DevLogScreen />);
    fireEvent.click(screen.getByRole("button", { name: /New session/ }));
    const sessionRoll = container.querySelector(".session-roll") as HTMLElement;

    sessionRoll.focus();
    fireEvent.keyDown(sessionRoll, { key: "Enter" });
    const trigger = dropdownTrigger() as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    expect(screen.getByRole("button", { name: "Log session (1 roll)" })).not.toBeNull();

    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    const dense = screen.getByRole("option", { name: "dense" });
    dense.focus();
    // Enter/Space on an option must not reach the row's clickable handler.
    fireEvent.keyDown(dense, { key: "Enter" });
    fireEvent.keyDown(dense, { key: " " });
    expect(dropdownTrigger()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Log session (1 roll)" })).not.toBeNull();

    fireEvent.click(dense);
    expect(dropdownTrigger()?.textContent).toContain("dense");
    expect(screen.getByRole("dialog")).not.toBeNull();
  });
});
