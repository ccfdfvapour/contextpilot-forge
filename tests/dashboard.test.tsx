// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../forge-app/static/dashboard/src/App";

afterEach(cleanup);
describe("Custom UI workflow", () => {
  it("shows an evidence-grounded score and supports scenario switching", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText("74")).toBeTruthy();
    expect(screen.getByText("Needs attention")).toBeTruthy();
    expect(screen.getAllByText("data residency has changed")).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText("Demo scenario"), "aligned");
    expect(await screen.findByText("Ready")).toBeTruthy();
    expect(
      screen.getByText("No explicit requirement conflicts found"),
    ).toBeTruthy();
  });
  it("opens graph evidence and closes the drawer with Escape", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("74");
    await user.click(screen.getByRole("button", { name: "Inspect CP-142" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "Ship customer data export",
      }),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("previews Jira actions in demo and prevents duplicate clicks in the session", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("74");
    await user.click(
      screen.getAllByRole("button", { name: "Flag in Jira" })[0],
    );
    expect((await screen.findByRole("status")).textContent).toContain(
      "No Jira data was changed",
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Comment previewed",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      within(screen.getByRole("dialog")).getByText(
        /ContextPilot found a requirement conflict/,
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Close action result" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("traces hidden dependencies and generates a reviewable checklist", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("74");
    await user.click(screen.getByRole("button", { name: "Dependencies" }));
    expect(
      screen.getByText("CP-145 puts 2 release items at risk"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Release checklist" }));
    const checkbox = screen.getAllByRole("checkbox")[0];
    await user.click(checkbox);
    expect((checkbox as HTMLInputElement).checked).toBe(true);
    await user.click(
      screen.getByRole("button", { name: "Post checklist to Jira" }),
    );
    expect(await screen.findByText("Checklist captured")).toBeTruthy();
  });
  it("shows explicit errors for live mode outside Forge without showing stale demo scores", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("74");
    await user.selectOptions(screen.getByLabelText("Data mode"), "live");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Live mode runs inside Jira",
    );
    expect(screen.queryByText("74")).toBeNull();
  });
  it("shows incomplete evidence and remote availability clearly", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("74");
    await user.selectOptions(
      screen.getByLabelText("Demo scenario"),
      "no-context",
    );
    expect(await screen.findByText("Insufficient context")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Ask ContextPilot" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "authenticated remote pipeline runs inside Jira",
      ),
    );
  });
});
