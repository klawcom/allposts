import { useRef, useState, type ComponentProps } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Smile, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { improveText } from "@/lib/ai.functions";
import { AI_IMPROVE_LABELS, EMOJI_GROUPS, type ImproveMode } from "@/lib/constants";
import { errMsg } from "@/lib/data";
import { insertAtSelection } from "@/lib/format";

const DEFAULT_MODES: ImproveMode[] = ["persuasivo", "emojis", "reescrever", "corrigir", "objetivo", "reduzir"];

type FieldEl = HTMLInputElement | HTMLTextAreaElement;

function applyFieldValue(el: FieldEl | null, next: string, onValueChange?: (v: string) => void) {
  if (onValueChange) {
    onValueChange(next);
    return;
  }
  if (!el) return;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, next);
  else el.value = next;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function AssistToolbar({
  getElement,
  getText,
  selectionRef,
  onApply,
  showEmoji = true,
  showAi = true,
  aiModes = DEFAULT_MODES,
  onGenerateFromProduct,
}: {
  getElement: () => FieldEl | null;
  getText: () => string;
  selectionRef: React.MutableRefObject<{ start: number | null; end: number | null }>;
  onApply: (next: string, cursor?: number) => void;
  showEmoji?: boolean;
  showAi?: boolean;
  aiModes?: ImproveMode[];
  onGenerateFromProduct?: () => Promise<string | null>;
}) {
  const fn = useServerFn(improveText);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [categoryIdx, setCategoryIdx] = useState(0);
  const [undoText, setUndoText] = useState<string | null>(null);

  const improve = useMutation({
    mutationFn: async (mode: ImproveMode) => {
      const current = getText();
      if (current.trim().length < 5) {
        throw new Error("Escreva pelo menos 5 caracteres para a IA editar este campo.");
      }
      const res = await fn({ data: { text: current, mode } });
      return { previous: current, next: res.result };
    },
    onSuccess: ({ previous, next }) => {
      setUndoText(previous);
      onApply(next);
      toast.success("Texto atualizado com IA");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const generateFromProduct = useMutation({
    mutationFn: async () => {
      if (!onGenerateFromProduct) return null;
      const previous = getText();
      const generated = await onGenerateFromProduct();
      if (!generated) return null;
      return { previous, next: generated };
    },
    onSuccess: (res) => {
      if (!res) return;
      setUndoText(res.previous);
      onApply(res.next);
      toast.success("Copy gerada com IA");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const captureSelection = () => {
    const el = getElement();
    if (el && document.activeElement === el) {
      selectionRef.current = {
        start: el.selectionStart ?? null,
        end: el.selectionEnd ?? null,
      };
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = getElement();
    const current = getText();
    const isFocused = el && document.activeElement === el;
    const start = isFocused ? (el.selectionStart ?? selectionRef.current.start) : selectionRef.current.start;
    const end = isFocused ? (el.selectionEnd ?? selectionRef.current.end) : selectionRef.current.end;
    const { value, cursor } = insertAtSelection(current, emoji, start, end);
    selectionRef.current = { start: cursor, end: cursor };
    onApply(value, cursor);
    setEmojiOpen(false);
  };

  const busy = improve.isPending || generateFromProduct.isPending;
  const activeGroup = EMOJI_GROUPS[categoryIdx] ?? EMOJI_GROUPS[0]!;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {showEmoji && (
        <Popover open={emojiOpen} onOpenChange={(open) => { if (open) captureSelection(); setEmojiOpen(open); }}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onMouseDown={captureSelection}>
              <Smile className="h-3.5 w-3.5" />
              Emojis
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2.5">
            <div className="mb-2 flex flex-wrap gap-1">
              {EMOJI_GROUPS.map((g, idx) => (
                <Button key={g.label} type="button" size="sm" variant={idx === categoryIdx ? "secondary" : "ghost"} className="h-6 px-2 text-[11px]" onClick={() => setCategoryIdx(idx)}>
                  {g.label}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {activeGroup.emojis.map((emoji) => (
                <Button key={emoji} type="button" variant="ghost" className="h-9 p-0 text-lg" aria-label={`Inserir emoji ${emoji}`} onClick={() => insertEmoji(emoji)}>
                  {emoji}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}
      {showAi && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-accent" />}
              IA
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60 max-w-[calc(100vw-2rem)]">
            {onGenerateFromProduct && (
              <DropdownMenuItem onSelect={() => generateFromProduct.mutate()}>
                Gerar copy persuasiva do produto
              </DropdownMenuItem>
            )}
            {aiModes.map((mode) => (
              <DropdownMenuItem key={mode} onSelect={() => improve.mutate(mode)}>
                {AI_IMPROVE_LABELS[mode]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {undoText !== null && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => { onApply(undoText); setUndoText(null); }}>
          <Undo2 className="h-3.5 w-3.5" />
          Desfazer IA
        </Button>
      )}
    </div>
  );
}

type AssistExtraProps = {
  onValueChange?: (value: string) => void;
  showEmoji?: boolean;
  showAi?: boolean;
  aiModes?: ImproveMode[];
  onGenerateFromProduct?: () => Promise<string | null>;
};

function useTextAssistField<T extends FieldEl>(
  value: unknown,
  defaultValue: unknown,
  onValueChange?: (value: string) => void,
) {
  const ref = useRef<T>(null);
  const selectionRef = useRef<{ start: number | null; end: number | null }>({ start: null, end: null });
  const getText = () => (value !== undefined ? String(value) : (ref.current?.value ?? String(defaultValue ?? "")));
  const rememberSelection = () => {
    const el = ref.current;
    if (!el) return;
    selectionRef.current = { start: el.selectionStart ?? null, end: el.selectionEnd ?? null };
  };
  const onApply = (next: string, cursor?: number) => {
    applyFieldValue(ref.current, next, onValueChange);
    if (cursor !== undefined) {
      requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(cursor, cursor);
      });
    }
  };
  return { ref, selectionRef, rememberSelection, getElement: () => ref.current, getText, onApply };
}

export function AssistTextarea({
  onValueChange,
  showEmoji = true,
  showAi = true,
  aiModes,
  onGenerateFromProduct,
  onBlur,
  onSelect,
  ...props
}: ComponentProps<typeof Textarea> & AssistExtraProps) {
  const field = useTextAssistField<HTMLTextAreaElement>(props.value, props.defaultValue, onValueChange);
  return (
    <div className="min-w-0">
      <Textarea
        ref={field.ref}
        {...props}
        onBlur={(e) => {
          field.rememberSelection();
          onBlur?.(e);
        }}
        onSelect={(e) => {
          field.rememberSelection();
          onSelect?.(e);
        }}
      />
      <AssistToolbar
        getElement={field.getElement}
        getText={field.getText}
        selectionRef={field.selectionRef}
        onApply={field.onApply}
        showEmoji={showEmoji}
        showAi={showAi}
        {...(aiModes ? { aiModes } : {})}
        {...(onGenerateFromProduct ? { onGenerateFromProduct } : {})}
      />
    </div>
  );
}

export function AssistInput({
  onValueChange,
  showEmoji = true,
  showAi = true,
  aiModes = ["emojis", "corrigir", "reescrever", "objetivo"],
  onBlur,
  onSelect,
  ...props
}: ComponentProps<typeof Input> & AssistExtraProps) {
  const field = useTextAssistField<HTMLInputElement>(props.value, props.defaultValue, onValueChange);
  return (
    <div className="min-w-0">
      <Input
        ref={field.ref}
        {...props}
        onBlur={(e) => {
          field.rememberSelection();
          onBlur?.(e);
        }}
        onSelect={(e) => {
          field.rememberSelection();
          onSelect?.(e);
        }}
      />
      <AssistToolbar
        getElement={field.getElement}
        getText={field.getText}
        selectionRef={field.selectionRef}
        onApply={field.onApply}
        showEmoji={showEmoji}
        showAi={showAi}
        aiModes={aiModes}
      />
    </div>
  );
}
