import api from './axios';

export const getSettings = (signal) => api.get('/settings', { signal }).then((r) => r.data.data);
export const updateReminders = (reminders) => api.patch('/settings', { reminders }).then((r) => r.data.data);
export const sendTestEmail = () => api.post('/settings/test-email').then((r) => r.data.data);
export const runRemindersNow = () => api.post('/settings/run-reminders').then((r) => r.data.data);
