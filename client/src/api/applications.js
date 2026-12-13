import api from './axios';

export const listApplications = (params, signal) =>
  api.get('/applications', { params, signal }).then((r) => r.data.data);

export const getStats = (signal) => api.get('/applications/stats', { signal }).then((r) => r.data.data);

export const createApplication = (body) => api.post('/applications', body).then((r) => r.data.data.application);

export const updateApplication = (id, body) =>
  api.patch(`/applications/${id}`, body).then((r) => r.data.data.application);

export const deleteApplication = (id) => api.delete(`/applications/${id}`).then((r) => r.data.data);

// Lets the sidebar counts and dashboard refresh after any change, without a global store.
export const notifyApplicationsChanged = () => window.dispatchEvent(new Event('applications:changed'));

export const getBoard = (params, signal) => api.get('/applications/board', { params, signal }).then((r) => r.data.data);

export const moveApplication = (id, body) =>
  api.patch(`/applications/${id}/move`, body).then((r) => r.data.data.application);

export const getApplicationOptions = (signal) =>
  api.get('/applications/options', { signal }).then((r) => r.data.data.items);
