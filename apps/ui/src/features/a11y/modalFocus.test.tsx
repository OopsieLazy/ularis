import { useRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useModalFocus, type ModalFocusOptions } from './modalFocus';

function TestDialog({
  onClose,
  options,
}: {
  onClose: () => void;
  options?: ModalFocusOptions;
}) {
  const ref = useRef<HTMLElement | null>(null);
  useModalFocus(ref, onClose, options);
  return (
    <div role="presentation">
      <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Test dialog">
        <button type="button" onClick={onClose}>
          Close
        </button>
        <input aria-label="Middle field" />
        <button type="button">Last action</button>
      </section>
    </div>
  );
}

function TriggerHarness({
  options,
  removeTrigger = false,
}: {
  options?: ModalFocusOptions;
  removeTrigger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [disabled, setDisabled] = useState(Boolean(options?.closeDisabled));
  const onClose = vi.fn(() => setOpen(false));
  return (
    <div>
      {!removeTrigger || !open ? (
        <button type="button" onClick={() => setOpen(true)}>
          Open dialog
        </button>
      ) : null}
      <button id="fallback" type="button">
        Fallback target
      </button>
      {open ? (
        <TestDialog
          onClose={() => {
            onClose();
            setOpen(false);
          }}
          options={{
            ...options,
            closeDisabled: disabled,
            returnFocusSelector: options?.returnFocusSelector ?? '#fallback',
          }}
        />
      ) : null}
      <button type="button" onClick={() => setDisabled(false)}>
        Allow close
      </button>
    </div>
  );
}

describe('useModalFocus', () => {
  it('moves focus into the dialog, traps Tab and Shift+Tab, and restores focus on close', async () => {
    render(<TriggerHarness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Test dialog' });
    const close = screen.getByRole('button', { name: 'Close' });
    const last = screen.getByRole('button', { name: 'Last action' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus to a data-autofocus field and restores the trigger on close', async () => {
    function AutoFocusDialog({ onClose }: { onClose: () => void }) {
      const ref = useRef<HTMLElement | null>(null);
      useModalFocus(ref, onClose, { returnFocusSelector: '#fallback' });
      return (
        <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Auto dialog">
          <input aria-label="Auto field" data-autofocus />
          <button type="button" onClick={onClose}>
            Close
          </button>
        </section>
      );
    }
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open auto dialog
          </button>
          <button id="fallback" type="button">
            Fallback target
          </button>
          {open ? <AutoFocusDialog onClose={() => setOpen(false)} /> : null}
        </div>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open auto dialog' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByLabelText('Auto field'));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it('can focus the dialog container and keeps Tab inside when there are no focusables', () => {
    function EmptyDialog() {
      const ref = useRef<HTMLElement | null>(null);
      useModalFocus(ref, () => undefined, { initialFocus: 'dialog' });
      return (
        <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Empty dialog">
          <p>Read only content</p>
        </section>
      );
    }
    render(<EmptyDialog />);
    const dialog = screen.getByRole('dialog', { name: 'Empty dialog' });
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(dialog);
  });

  it('respects a removed trigger by using the fallback selector', async () => {
    render(<TriggerHarness removeTrigger options={{ returnFocusSelector: '#fallback' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
    expect(screen.queryByRole('button', { name: 'Open dialog' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fallback target' }));
  });

  it('ignores Escape while busy and closes once enabled', () => {
    render(<TriggerHarness options={{ closeDisabled: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Allow close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks background siblings inert while a dialog is open and restores them on close', async () => {
    const { container } = render(<TriggerHarness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    const fallback = screen.getByRole('button', { name: 'Fallback target' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Test dialog' })).toBeTruthy();
    expect(trigger.hasAttribute('inert')).toBe(true);
    expect(fallback.hasAttribute('inert')).toBe(true);
    expect(container.firstElementChild?.hasAttribute('inert')).toBe(false);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(trigger.hasAttribute('inert')).toBe(false);
    expect(fallback.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});
