import api from './axios';

export const listInterviews = (params, signal) => api.get('/interviews', { params, signal }).then((r) => r.data.data);

export const createInterview = (body) => api.post('/interviews', body).then((r) => r.data.data.interview);

export const updateInterview = (id, body) => api.patch(`/interviews/${id}`, body).then((r) => r.data.data.interview);

export const deleteInterview = (id) => api.delete(`/interviews/${id}`).then((r) => r.data.data);
