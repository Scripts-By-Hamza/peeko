import { useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Check, Copy, Image as ImageIcon, Link2, Pause, Pin, Play, Search, Trash2, Type } from "lucide-react";
import { call, isTauri, on } from "../lib/bridge";
import { useToast } from "../lib/toast";
import type { ClipItem } from "../lib/types";
import { timeAgo } from "../lib/format";
import { IconButton } from "../components/ui";

const isLink = (t: string) => /^https?:\/\/\S+$/i.test(t.trim());

export default function Clipboard() {
  const [items, setItems] = useState<ClipItem[]>([]);
  const [q, setQ] = useState("");
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const { show } = useToast();

  useEffect(() => {
    void call<ClipItem[]>("clip_list").then((l) => setItems(l ?? []));
    return on<ClipItem[]>("clip://updated", setItems);
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = s ? items.filter((i) => i.kind === "text" && i.text?.toLowerCase().includes(s)) : items;
    // pinned first, then newest
    return [...filtered].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created - a.created);
  }, [items, q]);

  const copy = async (i: ClipItem) => {
    try {
      await call("clip_copy", { id: i.id });
      setCopied(i.id);
      setTimeout(() => setCopied((c) => (c === i.id ? null : c)), 1200);
    } catch (e) {
      show({ icon: <Copy size={18} />, title: "Couldn't copy", sub: String(e), tone: "red" });
    }
  };

  const togglePause = async () => {
    const p = !paused;
    setPaused(p);
    await call("clip_set_paused", { paused: p }).catch(() => {});
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2" style={{ color: "var(--muted)" }} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clipboard history…" className="field w-full pl-8" />
        </div>
        <button type="button" className="btn text-[12px]" onClick={togglePause} title="Pause saving new copies">
          {paused ? <Play size={13} /> : <Pause size={13} />}
          {paused ? "Resume" : "Pause"}
        </button>
        {confirmClear ? (
          <button
            type="button"
            className="btn text-[12px]"
            style={{ background: "color-mix(in srgb, var(--red) 25%, transparent)", color: "var(--red)" }}
            onClick={() => {
              void call("clip_clear");
              setConfirmClear(false);
            }}
            onMouseLeave={() => setConfirmClear(false)}
          >
            <Trash2 size={13} /> Clear all (keeps pinned)?
          </button>
        ) : (
          <button type="button" className="btn text-[12px]" onClick={() => setConfirmClear(true)}>
            <Trash2 size={13} /> Clear
          </button>
        )}
      </div>

      {paused && (
        <div className="rounded-xl px-3 py-1.5 text-[12px]" style={{ background: "color-mix(in srgb, var(--amber) 15%, transparent)", color: "var(--amber)" }}>
          Paused: new copies are not saved.
        </div>
      )}

      <div className="scroll -mr-2 min-h-0 flex-1 pr-2">
        {list.length === 0 ? (
          <div className="grid h-full place-items-center text-center text-[12px]" style={{ color: "var(--muted)" }}>
            {q ? "Nothing matches your search." : "Copy something (Ctrl + C) and it will show up here."}
            <br />
            Password managers are skipped automatically.
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {list.map((i) => (
              <li key={i.id} className="group flex items-start gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-[var(--card-2)]" style={{ background: "var(--card)" }}>
                <button type="button" onClick={() => copy(i)} className="flex min-w-0 flex-1 items-start gap-2.5 text-left" title="Click to copy">
                  <span className="mt-0.5 shrink-0" style={{ color: "var(--muted)" }}>
                    {i.kind === "image" ? <ImageIcon size={14} /> : isLink(i.text ?? "") ? <Link2 size={14} /> : <Type size={14} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    {i.kind === "image" && i.imagePath ? (
                      <span className="flex items-center gap-2">
                        {isTauri ? (
                          <img src={convertFileSrc(i.imagePath)} alt="" className="max-h-20 max-w-[220px] rounded-lg object-contain" style={{ background: "var(--card-2)" }} />
                        ) : null}
                        <span className="text-[11px]" style={{ color: "var(--muted)" }}>{i.width} × {i.height}</span>
                      </span>
                    ) : (
                      <span className={`line-clamp-3 text-[12.5px] break-words whitespace-pre-wrap ${isLink(i.text ?? "") ? "text-[var(--blue)]" : ""}`}>{i.text}</span>
                    )}
                    <span className="mt-0.5 block text-[10.5px]" style={{ color: "var(--faint)" }}>
                      {copied === i.id ? (
                        <span className="inline-flex items-center gap-1" style={{ color: "var(--green)" }}><Check size={11} /> Copied</span>
                      ) : (
                        timeAgo(i.created)
                      )}
                    </span>
                  </span>
                </button>
                <div className={`flex shrink-0 gap-0.5 ${i.pinned ? "" : "opacity-0 group-hover:opacity-100"}`}>
                  <IconButton title={i.pinned ? "Unpin" : "Pin (never deleted)"} active={i.pinned} onClick={() => void call("clip_toggle_pin", { id: i.id })}>
                    <Pin size={13} />
                  </IconButton>
                  <IconButton title="Delete" onClick={() => void call("clip_delete", { id: i.id })}>
                    <Trash2 size={13} />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
