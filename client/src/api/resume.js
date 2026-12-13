import api from './axios';

export const listResumeChecks = (params, signal) => api.get('/resume-checks', { params, signal }).then((r) => r.data.data);

export const getResumeCheck = (id, signal) => api.get(`/resume-checks/${id}`, { signal }).then((r) => r.data.data.check);

/** `formData` carries the file (field "resume") or pasted text (field "text"), plus the optional job fields. */
export const createResumeCheck = (formData) => api.post('/resume-checks', formData).then((r) => r.data.data.check);

export const rescoreResumeCheck = (id, body) => api.post(`/resume-checks/${id}/rescore`, body).then((r) => r.data.data.check);

export const deleteResumeCheck = (id) => api.delete(`/resume-checks/${id}`).then((r) => r.data.data);
