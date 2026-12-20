"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Highlighter } from "lucide-react";

interface HighlightablePassageProps {
  html: string;
  onHtmlChange: (nextHtml: string) => void;
}

interface FloatingButtonState {
  top: number;
  left: number;
}

export function HighlightablePassage({
  html,
  onHtmlChange,
}: HighlightablePassageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [buttonPos, setButtonPos] = useState<FloatingButtonState | null>(null);

  // Sync incoming html into the DOM only when the external string differs from current DOM
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (el.innerHTML !== html) {
      el.innerHTML = html;
    }
  }, [html]);

  const hideFloatingButton = useCallback(() => {
    setButtonPos(null);
    savedRangeRef.current = null;
  }, []);

  useEffect(() => {
    function handleDocumentMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-highlight-trigger='true']")) return;
      if (
        containerRef.current &&
        target &&
        !containerRef.current.contains(target)
      ) {
        hideFloatingButton();
      }
    }
    document.addEventListener("mousedown", handleDocumentMouseDown);
    return () =>
      document.removeEventListener("mousedown", handleDocumentMouseDown);
  }, [hideFloatingButton]);

  function handleMouseUp() {
    const el = containerRef.current;
    if (!el) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      hideFloatingButton();
      return;
    }

    const text = selection.toString().trim();
    if (!text) {
      hideFloatingButton();
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !el.contains(range.startContainer) ||
      !el.contains(range.endContainer)
    ) {
      hideFloatingButton();
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      hideFloatingButton();
      return;
    }

    savedRangeRef.current = range.cloneRange();
    setButtonPos({
      top: Math.max(8, rect.top - 42),
      left: Math.min(window.innerWidth - 150, Math.max(8, rect.left + rect.width / 2 - 64)),
    });
  }

  function applyHighlight() {
    const el = containerRef.current;
    const range = savedRangeRef.current;
    if (!el || !range) {
      hideFloatingButton();
      return;
    }

    try {
      const mark = document.createElement("mark");
      mark.className = "toeic-highlight";
      mark.setAttribute("title", "Bấm để bỏ highlight");

      try {
        range.surroundContents(mark);
      } catch {
        const fragment = range.extractContents();
        mark.appendChild(fragment);
        range.insertNode(mark);
      }

      window.getSelection()?.removeAllRanges();
      hideFloatingButton();
      onHtmlChange(el.innerHTML);
    } catch {
      window.getSelection()?.removeAllRanges();
      hideFloatingButton();
    }
  }

  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const el = containerRef.current;
    const target = event.target as HTMLElement | null;
    if (!el || !target) return;

    // Don't remove highlight if user just dragged to select text
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;

    const mark = target.closest("mark.toeic-highlight");
    if (!mark || !el.contains(mark)) return;

    const parent = mark.parentNode;
    if (!parent) return;

    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
    onHtmlChange(el.innerHTML);
  }

  return (
    <div className="relative">
      <div className="mb-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800 border border-amber-200/70">
        <Highlighter className="h-3.5 w-3.5 shrink-0 text-amber-600" />
        <span>
          Mẹo: Bôi đen đoạn văn để <strong>Highlight vàng</strong>, bấm vào chỗ đã tô để gỡ màu.
        </span>
      </div>

      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        onClick={handleClick}
        className="toeic-passage select-text"
      />

      {buttonPos && (
        <button
          type="button"
          data-highlight-trigger="true"
          onClick={applyHighlight}
          style={{
            position: "fixed",
            top: `${buttonPos.top}px`,
            left: `${buttonPos.left}px`,
            zIndex: 60,
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-300 px-3 py-1.5 text-xs font-bold text-slate-900 shadow-md transition-transform hover:scale-105 hover:bg-amber-400"
        >
          <Highlighter className="h-3.5 w-3.5" />
          <span>Highlight vàng</span>
        </button>
      )}
    </div>
  );
}
