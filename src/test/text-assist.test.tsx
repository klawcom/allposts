import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => vi.fn(async () => ({ result: "Texto melhorado" })),
  };
});

vi.mock("@/lib/ai.functions", () => ({
  improveText: vi.fn(),
}));

import { AssistTextarea } from "@/components/common/text-assist";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("AssistTextarea", () => {
  it("insere emoji no campo controlado mantendo o texto existente", () => {
    function Controlled() {
      const [val, setVal] = useState("Oferta boa");
      return (
        <AssistTextarea
          aria-label="Campo controlado"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onValueChange={setVal}
        />
      );
    }
    renderWithQuery(<Controlled />);
    fireEvent.click(screen.getByRole("button", { name: /emojis/i }));
    fireEvent.click(screen.getByRole("button", { name: "Inserir emoji 🔥" }));
    expect(screen.getByLabelText("Campo controlado")).toHaveValue("Oferta boa🔥");
  });

  it("insere emoji na posição do cursor quando o campo foi focado", () => {
    function Controlled() {
      const [val, setVal] = useState("Oferta boa");
      return (
        <AssistTextarea
          aria-label="Campo com cursor"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onValueChange={setVal}
        />
      );
    }
    renderWithQuery(<Controlled />);
    const textarea = screen.getByLabelText("Campo com cursor") as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(6, 6);
    fireEvent.select(textarea);
    fireEvent.click(screen.getByRole("button", { name: /emojis/i }));
    fireEvent.click(screen.getByRole("button", { name: "Inserir emoji 🎯" }));
    expect(textarea).toHaveValue("Oferta🎯 boa");
  });

  it("insere emoji em formulário não controlado preservando FormData", () => {
    let submitted = "";
    renderWithQuery(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitted = String(new FormData(e.currentTarget).get("notes") ?? "");
        }}
      >
        <AssistTextarea aria-label="Observações" name="notes" defaultValue="Link ativo" />
        <button type="submit">Enviar</button>
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: /emojis/i }));
    fireEvent.click(screen.getByRole("button", { name: "Inserir emoji ⚡" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(submitted).toBe("Link ativo⚡");
  });
});
