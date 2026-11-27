"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { commaValues, nameKey, topicNames } from "../photo-metadata";
import { Icon } from "./icons";

export default function CommaPicker({ label, ariaLabel, name, value, onChange, options, disabled, placeholder, wide }: {
  label: string; ariaLabel?: string; name?: string; value: string; onChange: (value: string) => void;
  options: string[]; disabled?: boolean; placeholder?: string; wide?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const suggestions = topicNames(options);
  const selected = new Set(commaValues(value).map(nameKey));
  const expanded = open && !disabled && suggestions.length > 0;
  const active = Math.min(highlight, Math.max(0, suggestions.length - 1));

  useEffect(() => {
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  useEffect(() => {
    if (expanded) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, expanded, id]);

  function add(option: string) {
    onChange(commaValues(`${value}, ${option}`).join(", "));
    setOpen(true);
    input.current?.focus();
  }
  function keyDown(event: KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
    if (event.key === "Tab") setOpen(false);
    if (!suggestions.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); setOpen(true);
      setHighlight(expanded ? (active + (event.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length : 0);
    }
    if (event.key === "Enter" && expanded) { event.preventDefault(); add(suggestions[active]); }
  }
  return <div ref={root} className={`field comma-picker ${wide ? "field-wide" : ""}`} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor={id}>{label}</label>
    <div className="comma-input-row">
      <input ref={input} id={id} name={name} value={value} disabled={disabled} placeholder={placeholder}
        aria-label={ariaLabel || label} role="combobox" aria-autocomplete="none" autoComplete="off"
        aria-expanded={expanded} aria-controls={`${id}-list`}
        aria-activedescendant={expanded ? `${id}-option-${active}` : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={keyDown}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }} />
      <button type="button" className="comma-toggle" aria-label={`Choose ${label}`} title={`Choose ${label}`}
        disabled={disabled || !suggestions.length} aria-expanded={expanded} aria-controls={`${id}-list`}
        onPointerDown={(event) => event.preventDefault()} onClick={() => { if (expanded) setOpen(false); else { input.current?.focus(); setOpen(true); } }}>
        <Icon name="chevron" />
      </button>
    </div>
    <div className="comma-options" role="listbox" id={`${id}-list`} aria-label={label} aria-multiselectable="true"
      data-open={expanded} aria-hidden={!expanded} inert={!expanded}>
      {suggestions.map((option, index) => <div role="option" id={`${id}-option-${index}`} key={nameKey(option)}
        aria-selected={selected.has(nameKey(option))} className={`comma-option ${active === index ? "is-highlighted" : ""}`}
        onPointerMove={() => setHighlight(index)} onPointerDown={(event) => event.preventDefault()} onClick={() => add(option)}>
        <span>{option}</span><span className="comma-check">{selected.has(nameKey(option)) && <Icon name="check" />}</span>
      </div>)}
    </div>
  </div>;
}
