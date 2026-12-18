import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, test } from "vite-plus/test";
import App from "../../App";
import { SHAPE_BANK_BY_CHAR } from "../data/bank";
import { SHAPE_ROOTS } from "../data/roots";
import { SHAPE_PROGRESS_KEY } from "../storage";
import { RootGlyph } from "../components/RootGlyph";

let approveConfirm = false;
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
});

async function openShapeTrack(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("radio", { name: "形码" }));
  await waitFor(() => expect(screen.getByTestId("shape-question")).toBeTruthy());
}

describe("Shape Practice UI & UI SDK Agent integration", () => {
  test("renders all 18 SVG glyphs and 8 descriptive roots cleanly with accessible names", () => {
    const svgRoots = SHAPE_ROOTS.filter((r) => r.glyph.kind === "svg");
    const descRoots = SHAPE_ROOTS.filter((r) => r.glyph.kind === "descriptive");

    const { container } = render(
      <div>
        {svgRoots.map((root) => (
          <RootGlyph key={root.id} entry={root} size="hero" />
        ))}
        {descRoots.map((root) => (
          <RootGlyph key={root.id} entry={root} size="hero" />
        ))}
      </div>,
    );

    expect(container.querySelectorAll("svg")).toHaveLength(18);
    expect(container.querySelectorAll(".shape-descriptor-hero")).toHaveLength(8);
    expect(screen.getByText("左手旁")).toBeTruthy();
    expect(screen.getByText("衣字底")).toBeTruthy();
    expect(screen.getByText("寿上 · 如「春、泰、奏」")).toBeTruthy();
  });

  test("switches to shape track, drills 1-key strokes, 2-key chars with two-stage correction, and 4-key combo", async () => {
    const user = userEvent.setup();
    render(<App />);

    await openShapeTrack(user);
    expect(location.hash).toBe("#shape/practice");

    // Course 01 defaults to 1-key root mode ("六画筑基")
    const rootInput = screen.getByLabelText<HTMLInputElement>("字根键位输入");
    expect(rootInput).toBeTruthy();

    // Switch to Course 07 (规则与难字, 2-key char mode)
    await user.click(screen.getByRole("button", { name: /规则与难字/ }));
    const charInput = screen.getByLabelText<HTMLInputElement>("形码输入");
    const charText = screen.getByTestId("shape-question").textContent!.trim();
    const entry = SHAPE_BANK_BY_CHAR.get(charText)!;
    expect(entry).toBeDefined();
    const answer = entry.firstKey + entry.lastKey;

    // 1st wrong key triggers clue without leaking answer letters
    const wrongKey = answer[0] === "z" ? "a" : "z";
    await user.type(charInput, wrongKey);
    expect(screen.getByText(/可对照下方拆解线索/)).toBeTruthy();
    expect(screen.queryByText(`正确按键：${answer.toUpperCase()}`)).toBeNull();

    // 2nd wrong key auto-reveals the full answer
    await user.type(charInput, wrongKey);
    expect(screen.getByText(/已展开完整按键提示/)).toBeTruthy();

    // Type correct 2-key shape code
    await user.type(charInput, answer);
    expect(screen.getByText("上一题")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(SHAPE_PROGRESS_KEY)!).correct).toBe(1);

    // Switch to Course 08 (音形四码, 4-key combo mode)
    await user.click(screen.getByRole("button", { name: /音形四码/ }));
    const comboInput = screen.getByLabelText<HTMLInputElement>("音形四码输入");
    const comboChar = screen.getByTestId("shape-question").textContent!.trim();
    const comboEntry = SHAPE_BANK_BY_CHAR.get(comboChar)!;
    const primaryCode =
      comboEntry.codes.find((c) => Boolean(c.pinyin) && !c.rare) ??
      comboEntry.codes.find((c) => Boolean(c.pinyin))!;
    const wrongShape = primaryCode.shapeCode[0] === "z" ? "a" : "z";

    // Type correct 2-key sound + wrong 3rd shape key -> sound stays locked
    await user.type(comboInput, primaryCode.soundCode + wrongShape);
    expect(comboInput.value).toBe(primaryCode.soundCode);
    expect(screen.getByText(/音码正确/)).toBeTruthy();

    // Finish remaining 2 shape keys
    await user.type(comboInput, primaryCode.shapeCode);
    expect(screen.getByText(`Rime ${primaryCode.soundCode}/${primaryCode.shapeCode}`)).toBeTruthy();
  });

  test("layout reference supports 3-layer keyboard, offline lookup, custom drill, and hash deep link", async () => {
    location.hash = "#shape/layout/o";
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "字根与拆字速查" })).toBeTruthy(),
    );
    expect(screen.getByText("日月目")).toBeTruthy();
    expect(screen.getByText(/O 键没有小字字根/)).toBeTruthy();

    // Switch keyboard layer to 小字代表
    await user.click(screen.getByRole("radio", { name: "小字代表" }));
    expect(screen.getAllByText("无小字").length).toBeGreaterThanOrEqual(2);

    // Hovering the Y key shows all 29 small characters in the inspector without truncation
    await user.hover(screen.getByRole("button", { name: /^形码 Y 键/ }));
    expect(screen.getByText("小字（29）")).toBeTruthy();
    expect(screen.getByTitle("曳，读叶")).toBeTruthy();
    expect(screen.getByTitle("聿，读玉")).toBeTruthy();

    // Switch to offline lookup tab
    await user.click(screen.getByRole("tab", { name: "单字离线查码" }));
    const lookupBox = screen.getByLabelText<HTMLInputElement>(
      "输入或粘贴汉字（最多 40 字，离线查码）",
    );
    await user.type(lookupBox, "鹤中𠮷");

    expect(
      screen.getByText("未收录：𠮷（绝不猜测拆码）。可导入本地 Rime 词典扩展，或前往", {
        exact: false,
      }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "用已查 2 字练形码" })).toBeTruthy();

    // Launch custom char drill from lookup results
    await user.click(screen.getByRole("button", { name: "用已查 2 字练形码" }));
    await waitFor(() => expect(screen.getByTestId("shape-question")).toBeTruthy());
    expect(screen.getByText("自选字单（2 字 · 形码）")).toBeTruthy();
  });

  test("all shape UI SDK controls are named and destructive reset obeys data-agent-confirm", async () => {
    approveConfirm = false;
    const user = userEvent.setup();
    render(<App />);
    await openShapeTrack(user);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    // Check every visible UI SDK control on practice page has a name
    const practiceComponents = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of practiceComponents) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
    }

    // Produce one mistake so reset AlertDialog trigger appears on mistakes page
    const rootInput = screen.getByLabelText<HTMLInputElement>("字根键位输入");
    await user.type(rootInput, "q");

    // Navigate to mistakes page and verify all controls named
    await user.click(screen.getByRole("button", { name: /形码错题/ }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "形码错题本" })).toBeTruthy());

    const mistakeComponents = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of mistakeComponents) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
    }

    // Destructive confirm action is refused when allow returns false, then succeeds when approved
    const resetStep = {
      steps: [
        { ref: "确认重置全部形码进度？", action: "open" },
        { ref: "确认重置全部形码进度？", action: "press", args: ["永久清空形码记录"] },
      ],
    };
    await act(async () => {
      const denied = await agent.act(resetStep);
      expect(denied.ok).toBe(false);
      expect(denied.error?.message).toMatch(/refused|person|confirm/i);
    });
    expect(screen.getByText("1 道形码错题待复习")).toBeTruthy();

    approveConfirm = true;
    await act(async () => {
      const allowed = await agent.act(resetStep);
      expect(allowed.ok, allowed.error?.message).toBe(true);
    });
    expect(screen.getByText("形码错题本还是空的。")).toBeTruthy();

    // Also verify layout & random pages have zero unnamed controls
    await user.click(screen.getByRole("button", { name: "随机测验" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "形码随机测验" })).toBeTruthy());
    for (const entry of agent.snapshot().filter((e) => !e.offPage && e.component !== "more")) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
    }

    await user.click(screen.getByRole("button", { name: "字根速查" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "字根与拆字速查" })).toBeTruthy(),
    );
    for (const entry of agent.snapshot().filter((e) => !e.offPage && e.component !== "more")) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
    }
  });

  test("browser hashchange restores live pinyin session after leaving layout or shape", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Go to pinyin layout (clears active pinyin session)
    await user.click(screen.getByRole("button", { name: "键位速查" }));
    expect(screen.queryByLabelText("双拼输入")).toBeNull();

    // Simulate browser navigation to #shape/layout/o then back to #practice
    await act(async () => {
      location.hash = "#shape/layout/o";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "字根与拆字速查" })).toBeTruthy(),
    );
    expect(screen.getByText("无小字")).toBeTruthy();

    await act(async () => {
      location.hash = "#practice";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() => expect(screen.getByLabelText("双拼输入")).toBeTruthy());

    // Clicking the current route again must not swallow a later hashchange back to that route.
    await user.click(screen.getByRole("button", { name: "进阶练习" }));
    await act(async () => {
      location.hash = "#shape/layout/o";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "字根与拆字速查" })).toBeTruthy(),
    );
    await act(async () => {
      location.hash = "#practice";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() => expect(screen.getByLabelText("双拼输入")).toBeTruthy());
  });

  test("Tab after completing a shape item focuses restart first and rule drill restart keeps filter", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      "hexi-shape-v1",
      JSON.stringify({
        schemaVersion: 1,
        attempts: 2,
        correct: 1,
        sessions: 0,
        completed: [],
        mistakes: {},
        days: {},
        keyStats: {},
        ruleStats: { crossing: { ruleId: "crossing", attempts: 2, errors: 1 } },
      }),
    );
    location.hash = "#shape/mistakes";
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "形码错题本" })).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "定向练习相交不拆" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "规则定向 · 相交不拆" })).toBeTruthy(),
    );

    // Restart must preserve the rule filter rather than falling back to generic random drill.
    await user.click(screen.getByRole("button", { name: "重新开始" }));
    expect(screen.getByRole("heading", { name: "规则定向 · 相交不拆" })).toBeTruthy();

    // Complete item 1 so ShapeReviewBar appears, then Tab from input must land on 重新开始.
    const charInput = screen.getByLabelText<HTMLInputElement>("形码输入");
    const firstChar = screen.getByTestId("shape-question").textContent?.trim() ?? "";
    const answerMap: Record<string, string> = { 鹤: "dn", 中: "ll", 丰: "al" };
    await user.type(charInput, answerMap[firstChar] ?? "dn");
    expect(screen.getByRole("button", { name: "展开上一题拆解" })).toBeTruthy();

    charInput.focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "重新开始" }));
  });
});
