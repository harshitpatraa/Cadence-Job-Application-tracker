export const STATUSES = ['Wishlist', 'Applied', 'Assessment', 'Interview', 'Final Round', 'Offer', 'Rejected'];
export const JOB_TYPES = ['Internship', 'Full-time', 'Part-time', 'Contract'];
export const WORK_MODES = ['On-site', 'Hybrid', 'Remote'];

// Fields the list endpoint may sort by (whitelist keeps arbitrary input out of the query).
export const SORT_FIELDS = ['updatedAt', 'createdAt', 'appliedDate', 'company', 'role', 'status'];

export const IN_PROGRESS_STATUSES = ['Applied', 'Assessment', 'Interview', 'Final Round'];
export const INTERVIEW_STATUSES = ['Interview', 'Final Round'];

export const INTERVIEW_TYPES = ['Online assessment', 'Phone screen', 'Technical', 'HR', 'Managerial', 'Group discussion', 'Take-home', 'Other'];
export const INTERVIEW_MODES = ['Online', 'On-site', 'Phone'];
export const INTERVIEW_STATUS_VALUES = ['Scheduled', 'Completed', 'Cancelled'];
export const INTERVIEW_OUTCOMES = ['Pending', 'Passed', 'Failed'];

// Stages where a follow-up still makes sense (everything except Offer and Rejected).
export const ACTIVE_STATUSES = ['Wishlist', 'Applied', 'Assessment', 'Interview', 'Final Round'];
