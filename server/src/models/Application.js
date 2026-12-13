import mongoose from 'mongoose';
import { JOB_TYPES, STATUSES, WORK_MODES } from '../constants/application.js';

const text = (max) => ({ type: String, trim: true, maxlength: max, default: null });

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: STATUSES, default: 'Applied' },
    jobType: { type: String, enum: JOB_TYPES, default: 'Internship' },
    workMode: { type: String, enum: WORK_MODES, default: 'On-site' },
    location: text(120),
    source: text(80),
    link: text(500),
    salary: text(60),
    appliedDate: { type: Date, default: null },
    followUpDate: { type: Date, default: null },
    notes: text(2000),
    // Position inside its Kanban column (lower = higher up). Gaps between values let one card move
    // by changing only its own number; see services/boardOrder.js.
    order: { type: Number, default: null },
    // When the follow-up reminder email was last sent (used so each follow-up date is emailed once).
    followUpReminderSentAt: { type: Date, default: null },
    // Every stage change is recorded so the analytics work later can build funnels and timelines.
    statusHistory: { type: [statusEventSchema], default: [] },
  },
  { timestamps: true }
);

// Default list (no filters), filtered by stage, and sorted by applied date: all start with `user`
// so every query is served from an index scoped to one person's data.
applicationSchema.index({ user: 1, updatedAt: -1 });
applicationSchema.index({ user: 1, status: 1, updatedAt: -1 });
applicationSchema.index({ user: 1, appliedDate: -1 });
applicationSchema.index({ user: 1, status: 1, order: 1 }); // Kanban columns

applicationSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.user;
    delete ret.followUpReminderSentAt;
    return ret;
  },
});

export const Application = mongoose.model('Application', applicationSchema);
