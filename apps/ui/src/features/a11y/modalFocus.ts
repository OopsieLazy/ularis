/**
 * Shared modal keyboard/accessibility behaviour for Ularis dialogs.
 *
 * Modal dialogs already use role="dialog" + aria-modal + aria-labelledby.
 * This hook adds the keyboard contract those semantics promise:
 * - move focus into the dialog on open (marked autofocus, or the dialog itself);
 * - trap Tab / Shift+Tab inside the dialog;
 * - close with Escape unless the dialog marks itself busy;
 * - restore focus to the trigger when closing (or a sensible fallback if the
 *   trigger disappeared, e.g. a Settings menu item that closed with the menu).
 */
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface ModalFocusOptions {
  /** When false the hook is inert (used by inline App dialogs). */
  active?: boolean;
  /** Busy dialogs ignore Escape while their operation is in flight. */
  closeDisabled?: boolean;
  /** Fallback selector when the original trigger was removed before close. */
  returnFocusSelector?: string;
  /**
   * `dialog` focuses the dialog container (announces its label/content) instead
   * of the first control. Defaults to `auto`: an existing focus (autoFocus),
   * then `[autofocus]`, then first focusable, then the dialog container.
   */
  initialFocus?: 'auto' | 'dialog';
}

function focusableElements(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hidden &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.tabIndex !== -1 &&
      window.getComputedStyle(element).display !== 'none' &&
      window.getComputedStyle(element).visibility !== 'hidden',
  );
}

export function useModalFocus<T extends HTMLElement>(
  dialogRef: RefObject<T | null>,
  onClose: () => void,
  options: ModalFocusOptions = {},
): void {
  const {
    active = true,
    closeDisabled = false,
    returnFocusSelector,
    initialFocus = 'auto',
  } = options;
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    closeDisabledRef.current = closeDisabled;
  }, [closeDisabled]);

  useEffect(() => {
    if (!active) {
      return;
    }
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const dialogElement: HTMLElement = dialog;
    if (!dialogElement.hasAttribute('tabindex')) {
      dialogElement.setAttribute('tabindex', '-1');
    }
    const previousFocus =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;

    // Move focus inside if React's autoFocus did not already do so.
    if (!dialogElement.contains(document.activeElement)) {
      const autofocusTarget = dialogElement.querySelector<HTMLElement>('[autofocus]');
      const firstFocusable = focusableElements(dialogElement)[0] ?? null;
      const target =
        initialFocus === 'dialog'
          ? dialogElement
          : (autofocusTarget ?? firstFocusable ?? dialogElement);
      target.focus({ preventScroll: true });
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (closeDisabledRef.current) {
          return;
        }
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const focusables = focusableElements(dialogElement);
      if (focusables.length === 0) {
        event.preventDefault();
        dialogElement.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!dialogElement.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const fallback = returnFocusSelector
        ? document.querySelector<HTMLElement>(returnFocusSelector)
        : null;
      const restoreTarget =
        previousFocus && previousFocus.isConnected && !dialogElement.contains(previousFocus)
          ? previousFocus
          : fallback;
      if (restoreTarget && restoreTarget.isConnected) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [active, dialogRef, initialFocus, returnFocusSelector]);
}
