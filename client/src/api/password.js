import api from './axios';

export const requestPasswordReset = (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data.data);

export const checkResetToken = (token) => api.post('/auth/reset-password/check', { token }).then((r) => r.data.data.valid);

export const resetPassword = (token, password) => api.post('/auth/reset-password', { token, password }).then((r) => r.data.data);
