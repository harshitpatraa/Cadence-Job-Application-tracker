import { useState } from 'react';
import { createApplication, deleteApplication, updateApplication } from '../api/applications';
import { parseApiError } from '../api/axios';
import ApplicationForm from './ApplicationForm';
import ConfirmDialog from './ConfirmDialog';
import Drawer from './Drawer';

/**
 * Add/edit drawer with delete, used by the Kanban board.
 * `state` is null (closed) or { application, defaultStatus }; application is null when adding.
 */
export default function ApplicationDrawer({ state, onClose, onSaved, onDeleted, onError }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const editing = state?.application;

  const handleSave = async (payload) => {
    if (editing) await updateApplication(editing.id, payload);
    else await createApplication(payload);
    onSaved(editing ? 'Changes saved' : 'Application added');
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteApplication(editing.id);
      setConfirming(false);
      onDeleted('Application deleted');
    } catch (err) {
      setConfirming(false);
      onError(parseApiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Drawer open={Boolean(state)} title={editing ? 'Edit application' : 'Add application'} onClose={onClose}>
        {state && (
          <ApplicationForm
            key={editing?.id || `new-${state.defaultStatus || ''}`}
            application={editing}
            defaultStatus={state.defaultStatus}
            onSubmit={handleSave}
            onCancel={onClose}
            onDelete={editing ? () => setConfirming(true) : undefined}
          />
        )}
      </Drawer>
      <ConfirmDialog
        open={confirming}
        title="Delete this application?"
        message={editing ? `${editing.company} (${editing.role}) and its interviews will be removed permanently.` : ''}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
