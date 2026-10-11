import { Copy, Download, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Receipt } from '@receipts/core';
import { SIZES, altText, linkFor, receiptSvg, redact, toPng, type Redacted } from './share.ts';

const download = (blob: Blob, name: string) => {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  URL.revokeObjectURL(a.href);
};

export function ShareSheet({ receipt, onClose, onShared }: { receipt: Receipt; onClose(): void; onShared(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const red = useMemo(() => redact(receipt), [receipt]);
  const [note, setNote] = useState('');

  useEffect(() => dialog.current?.showModal(), []);

  const run = async (work: () => Promise<string>) => {
    try {
      setNote(await work());
      onShared();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'That did not work.');
    }
  };
  const png = (size: keyof typeof SIZES) => async () => {
    const blob = await toPng(red, SIZES[size]);
    const file = new File([blob], `receipt-${size}.png`, { type: 'image/png' });
    if (size === 'story' && navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], text: altText(red) });
    else download(blob, file.name);
    return 'Image ready.';
  };

  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="Share a redacted receipt">
      <button type="button" className="btn quiet close" onClick={() => dialog.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>Share this receipt</h2>
      <p className="dim">
        Names, rooms and your words are removed. Only the hour, device kinds, evidence grade and verdict remain. The
        link keeps them in the part of the URL that is never sent to a server.
      </p>
      <div className="preview" dangerouslySetInnerHTML={{ __html: receiptSvg(red, 540, 675) }} />
      <p className="dim">{altText(red)}</p>
      <div className="sheet-actions">
        <button
          type="button"
          className="btn"
          onClick={() => run(async () => (await navigator.clipboard.writeText(await linkFor(red)), 'Link copied.'))}
        >
          <Copy size={16} aria-hidden /> Copy link
        </button>
        <button type="button" className="btn" onClick={() => run(png('story'))}>
          <Share2 size={16} aria-hidden /> Story 1080×1350
        </button>
        <button type="button" className="btn" onClick={() => run(png('card'))}>
          <Download size={16} aria-hidden /> Card 1200×630
        </button>
      </div>
      <p role="status" className="dock-note">
        {note}
      </p>
    </dialog>
  );
}

export function SharedReceipt({ red, onClose }: { red: Redacted; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="A shared receipt">
      <button type="button" className="btn quiet close" onClick={() => dialog.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>Someone shared a receipt</h2>
      <div className="preview" dangerouslySetInnerHTML={{ __html: receiptSvg(red, 540, 675) }} />
      <p className="dim">{altText(red)}</p>
    </dialog>
  );
}
