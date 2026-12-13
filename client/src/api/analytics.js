import api from './axios';

export const getAnalytics = (range, signal) => api.get('/analytics', { params: { range }, signal }).then((r) => r.data.data);
