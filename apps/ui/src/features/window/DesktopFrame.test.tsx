import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DesktopResizeHandles, DesktopTitlebar } from './DesktopFrame';

describe('<DesktopTitlebar />', () => {
  it('renders accessible window controls, a drag region, and calls handlers', () => {
    const onMinimize = vi.fn();
    const onToggleMaximize = vi.fn();
    const onClose = vi.fn();
    const { container } = render(
      <DesktopTitlebar
        maximized={false}
        onMinimize={onMinimize}
        onToggleMaximize={onToggleMaximize}
        onClose={onClose}
      />,
    );

    const dragZone = container.querySelector('.desktop-drag-zone');
    expect(dragZone?.getAttribute('data-tauri-drag-region')).toBe('deep');
    // The decorative grip/title must not become extra screen-reader noise.
    expect(dragZone?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('group', { name: 'Window controls' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Minimize window' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maximize window' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close window' }));
    expect(onMinimize).toHaveBeenCalledTimes(1);
    expect(onToggleMaximize).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches the middle control to Restore window when maximized', () => {
    render(
      <DesktopTitlebar
        maximized
        onMinimize={vi.fn()}
        onToggleMaximize={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Maximize window' })).toBeNull();
    const restore = screen.getByRole('button', { name: 'Restore window' });
    expect(restore.getAttribute('title')).toBe('Restore');
  });
});

describe('<DesktopResizeHandles />', () => {
  it('renders eight decorative handles and starts resizing on left mouse down only', () => {
    const onResizeStart = vi.fn();
    const { container, rerender } = render(
      <DesktopResizeHandles disabled={false} onResizeStart={onResizeStart} />,
    );
    const handles = container.querySelectorAll('.desktop-resize-handle');
    expect(handles).toHaveLength(8);
    expect([...handles].every((handle) => handle.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );

    const northEast = container.querySelector<HTMLElement>(
      '.desktop-resize-handle--northeast',
    );
    expect(northEast).toBeTruthy();
    fireEvent.mouseDown(northEast!, { button: 2 });
    expect(onResizeStart).not.toHaveBeenCalled();
    fireEvent.mouseDown(northEast!, { button: 0 });
    expect(onResizeStart).toHaveBeenCalledWith('NorthEast');

    fireEvent.mouseDown(
      container.querySelector<HTMLElement>('.desktop-resize-handle--west')!,
      { button: 0 },
    );
    expect(onResizeStart).toHaveBeenLastCalledWith('West');

    rerender(<DesktopResizeHandles disabled onResizeStart={onResizeStart} />);
    expect(container.querySelectorAll('.desktop-resize-handle')).toHaveLength(0);
  });
});
