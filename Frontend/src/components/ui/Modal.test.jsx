// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Modal, { ConfirmDialog } from './Modal.jsx';

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

function Harness({ onCloseSpy }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      {open && (
        <Modal
          title="Delete this report?"
          description="This cannot be undone."
          onClose={() => {
            onCloseSpy?.();
            setOpen(false);
          }}
          footer={
            <>
              <button type="button" data-autofocus>
                Cancel
              </button>
              <button type="button">Delete</button>
            </>
          }
        >
          <p>Report for Gulshan-e-Iqbal</p>
        </Modal>
      )}
    </div>
  );
}

describe('Modal', () => {
  it('exposes dialog semantics labelled by its heading', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const titleId = dialog.getAttribute('aria-labelledby');
    expect(titleId).toBeTruthy();
    expect(document.getElementById(titleId)).toHaveTextContent(
      'Delete this report?'
    );
    const descriptionId = dialog.getAttribute('aria-describedby');
    expect(document.getElementById(descriptionId)).toHaveTextContent(
      'This cannot be undone.'
    );
    expect(
      screen.getByRole('button', { name: 'Close dialog' })
    ).toBeInTheDocument();
  });

  it('moves focus inside on open and returns it to the opener on Escape', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open dialog' });
    opener.focus();
    fireEvent.click(opener);

    // The safe action is marked data-autofocus.
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on backdrop click but not on clicks inside the dialog', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
    const dialog = screen.getByRole('dialog');

    fireEvent.click(screen.getByText('Report for Gulshan-e-Iqbal'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(dialog.parentElement);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('traps Tab within the dialog in both directions', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));

    const close = screen.getByRole('button', { name: 'Close dialog' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const confirm = screen.getByRole('button', { name: 'Delete' });

    confirm.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();

    cancel.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    // Mid-list Tab is left to the browser; focus is not forced elsewhere.
    expect(cancel).toHaveFocus();
  });

  it('Escape closes only the topmost of nested dialogs', () => {
    const onOuterClose = vi.fn();
    const onInnerClose = vi.fn();
    render(
      <>
        <Modal title="Report details" onClose={onOuterClose}>
          <p>Outer</p>
        </Modal>
        <Modal title="Reject this report?" onClose={onInnerClose}>
          <p>Inner</p>
        </Modal>
      </>
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onInnerClose).toHaveBeenCalledTimes(1);
    expect(onOuterClose).not.toHaveBeenCalled();
  });

  it('returns focus into the overlay underneath when the opener is gone', () => {
    const outer = (
      <Modal title="Report details" onClose={vi.fn()}>
        <button type="button" data-autofocus>
          Close details
        </button>
      </Modal>
    );
    const { rerender } = render(
      <>
        {outer}
        <Modal title="Reject this report?" onClose={vi.fn()}>
          <p>Inner</p>
        </Modal>
      </>
    );
    rerender(<>{outer}</>);
    expect(
      screen.getByRole('button', { name: 'Close details' })
    ).toHaveFocus();
  });
});

describe('ConfirmDialog', () => {
  it('names the record, focuses Cancel, and reports the confirm click', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        title="Reject this report?"
        message="Reject the flagged report for Clifton, Karachi? It will leave the active queue."
        confirmLabel="Reject report"
        onConfirm={onConfirm}
        onClose={onClose}
      />
    );

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText(/Clifton, Karachi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Reject report' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cannot be dismissed while the action is busy', () => {
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        title="Delete your account?"
        message="Deleting the account for person@example.com."
        confirmLabel="Yes, delete my account"
        busy
        busyLabel="Deleting..."
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
  });
});
