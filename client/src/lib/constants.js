export const STATUSES = ['Wishlist', 'Applied', 'Assessment', 'Interview', 'Final Round', 'Offer', 'Rejected'];
export const JOB_TYPES = ['Internship', 'Full-time', 'Part-time', 'Contract'];
export const WORK_MODES = ['On-site', 'Hybrid', 'Remote'];
export const SOURCES = ['LinkedIn', 'Internshala', 'Company website', 'Campus placement', 'Referral', 'Naukri', 'Wellfound'];

export const SORT_FIELDS = ['updatedAt', 'createdAt', 'appliedDate', 'company', 'role', 'status'];
export const PAGE_SIZES = [10, 20, 50];
export const WEEKLY_GOAL = 10;

// Statuses where a follow-up date still matters.
export const ACTIVE_STATUSES = ['Wishlist', 'Applied', 'Assessment', 'Interview', 'Final Round'];

// Colors for each stage, following the Cadence palette. `bar` is used for charts.
export const STATUS_STYLES = {
  Wishlist: { badge: 'bg-surface-highest text-ink-variant', dot: 'bg-outline', bar: 'bg-outline' },
  Applied: { badge: 'bg-brand-container/25 text-brand', dot: 'bg-brand', bar: 'bg-brand' },
  Assessment: { badge: 'bg-warning-container text-warning-on', dot: 'bg-warning', bar: 'bg-warning' },
  Interview: { badge: 'bg-cyan-accent/15 text-cyan-accent', dot: 'bg-cyan-accent', bar: 'bg-cyan-accent' },
  'Final Round': { badge: 'bg-indigo-accent/25 text-brand-on-container', dot: 'bg-indigo-accent', bar: 'bg-indigo-accent' },
  Offer: { badge: 'bg-success-container text-success-on', dot: 'bg-success', bar: 'bg-success' },
  Rejected: { badge: 'bg-rejected-container text-rejected-on', dot: 'bg-rejected', bar: 'bg-rejected' },
};

export const INTERVIEW_TYPES = ['Online assessment', 'Phone screen', 'Technical', 'HR', 'Managerial', 'Group discussion', 'Take-home', 'Other'];
export const INTERVIEW_MODES = ['Online', 'On-site', 'Phone'];
export const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Cancelled'];
export const INTERVIEW_OUTCOMES = ['Pending', 'Passed', 'Failed'];

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_EXTENSIONS = ['.pdf', '.docx', '.tex', '.txt'];
export const JOB_DESCRIPTION_MAX = 10_000;
export const RESUME_TEXT_MAX = 30_000;

// Colors for each score label, following the Cadence palette. Text is always shown too, so color is never the only signal.
export const SCORE_STYLES = {
  Excellent: { text: 'text-success', bar: 'bg-success', ring: 'stroke-success', badge: 'bg-success-container text-success-on' },
  Good: { text: 'text-cyan-accent', bar: 'bg-cyan-accent', ring: 'stroke-cyan-accent', badge: 'bg-cyan-accent/15 text-cyan-accent' },
  'Needs work': { text: 'text-warning', bar: 'bg-warning', ring: 'stroke-warning', badge: 'bg-warning-container text-warning-on' },
  Poor: { text: 'text-rejected', bar: 'bg-rejected', ring: 'stroke-rejected', badge: 'bg-rejected-container text-rejected-on' },
};

export const labelForScore = (score) => (score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Needs work' : 'Poor');
