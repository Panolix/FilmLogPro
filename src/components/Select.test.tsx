// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Modal from "./Modal";
import Select from "./Select";

function Harness({
  initial = "a",
  onRowKeyDown,
}: {
  initial?: string;
  onRowKeyDown?: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [external, setExternal] = useState<string | null>(null);
  const current = external ?? value;
  return (
    <div onKeyDown={onRowKeyDown} role="button" tabIndex={0} data-testid="row">
      <Select
        value={current}
        onChange={(next) => {
          setExternal(null);
          setValue(next);
        }}
      >
        <option value="a">Alpha</option>
        <option value="b">Bravo</option>
        <option value="c" disabled>
          Charlie
        </option>
      </Select>
      <button type="button" onClick={() => setExternal("c")}>
        external
      </button>
      <output data-testid="value">{current}</output>
    </div>
  );
}

afterEach(cleanup);

describe("Select", () => {
  it("renders the selected label and opens a portal menu on the existing csd styles", async () => {
    render(<Harness />);
    const trigger = screen.getByRole("combobox");
    expect(trigger.textContent).toContain("Alpha");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("listbox");
    expect(menu.parentElement).toBe(document.body);
    expect(menu.classList.contains("csd-menu")).toBe(true);
    expect(menu.classList.contains("is-open")).toBe(true);

    fireEvent.click(screen.getByRole("option", { name: /Bravo/ }));
    expect(screen.getByTestId("value").textContent).toBe("b");
    expect(trigger.textContent).toContain("Bravo");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => expect(document.querySelector(".csd-menu")).toBeNull());
  });

  it("updates the visible label when the value changes programmatically", () => {
    render(<Harness />);
    const trigger = screen.getByRole("combobox");
    fireEvent.click(screen.getByRole("button", { name: "external" }));
    expect(trigger.textContent).toContain("Charlie");
  });

  it("keeps trigger and menu keys from bubbling into parent handlers", () => {
    const onRowKeyDown = vi.fn();
    render(<Harness onRowKeyDown={onRowKeyDown} />);
    const trigger = screen.getByRole("combobox");
    trigger.focus();

    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(onRowKeyDown).not.toHaveBeenCalled();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    const options = screen.getAllByRole("option");
    expect(document.activeElement).toBe(options[0]);
    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[1]);
    fireEvent.keyDown(options[1], { key: "ArrowDown" });
    // Skips the disabled option and wraps to the first one.
    expect(document.activeElement).toBe(options[0]);
    // Enter/Space on an option must not bubble to a clickable parent row.
    fireEvent.keyDown(options[0], { key: "Enter" });
    fireEvent.keyDown(options[0], { key: " " });
    expect(onRowKeyDown).not.toHaveBeenCalled();
  });

  it("closes on Escape without reaching window listeners (so modals stay open)", () => {
    const windowKeyDown = vi.fn();
    window.addEventListener("keydown", windowKeyDown);
    render(<Harness />);
    const trigger = screen.getByRole("combobox");
    fireEvent.click(trigger);
    const selected = screen.getByRole("option", { name: /Alpha/ });

    fireEvent.keyDown(selected, { key: "Escape" });
    expect(windowKeyDown).not.toHaveBeenCalled();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    window.removeEventListener("keydown", windowKeyDown);
  });

  it("captures Escape even when focus is outside the menu options", () => {
    render(<Harness />);
    const trigger = screen.getByRole("combobox");
    fireEvent.click(trigger);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("does not close a Modal when clicking an option in the portaled menu", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Test modal" onClose={onClose}>
        <Select value="a" onChange={() => undefined}>
          <option value="a">Alpha</option>
          <option value="b">Bravo</option>
        </Select>
      </Modal>
    );
    fireEvent.click(screen.getByRole("combobox"));
    const option = screen.getByRole("option", { name: "Bravo" });
    fireEvent.mouseDown(option);
    fireEvent.click(option);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("closes when clicking outside the trigger and menu", async () => {
    render(<Harness />);
    const trigger = screen.getByRole("combobox");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(document.body);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => expect(document.querySelector(".csd-menu")).toBeNull());
  });

  it("moves Tab focus relative to the trigger inside a modal panel", () => {
    render(
      <div className="modal-panel">
        <button type="button">Before</button>
        <Select value="a" onChange={() => undefined}>
          <option value="a">Alpha</option>
          <option value="b">Bravo</option>
        </Select>
        <input aria-label="After" />
      </div>
    );
    const before = screen.getByRole("button", { name: "Before" });
    const trigger = screen.getByRole("combobox");
    const after = screen.getByLabelText("After");
    for (const element of [before, trigger, after]) {
      Object.defineProperty(element, "offsetWidth", { configurable: true, value: 100 });
      Object.defineProperty(element, "offsetHeight", { configurable: true, value: 20 });
    }

    fireEvent.click(trigger);
    const firstOption = screen.getAllByRole("option")[0];
    firstOption.focus();
    fireEvent.keyDown(firstOption, { key: "Tab" });
    expect(document.activeElement).toBe(after);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    const secondOption = screen.getAllByRole("option")[0];
    secondOption.focus();
    fireEvent.keyDown(secondOption, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(before);
  });
});
