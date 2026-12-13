import mongoose from 'mongoose';
import { INTERVIEW_MODES, INTERVIEW_OUTCOMES, INTERVIEW_STATUS_VALUES, INTERVIEW_TYPES } from '../constants/application.js';

const text = (max) => ({ type: String, trim: true, maxlength: max, default: null });

const interviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
    round: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: INTERVIEW_TYPES, default: 'Technical' },
    scheduledAt: { type: Date, required: true },
    mode: { type: String, enum: INTERVIEW_MODES, default: 'Online' },
    meetingLink: text(500),
    interviewer: text(120),
    status: { type: String, enum: INTERVIEW_STATUS_VALUES, default: 'Scheduled' },
    outcome: { type: String, enum: INTERVIEW_OUTCOMES, default: 'Pending' },
    prepNotes: text(2000),
    questionsAsked: text(2000),
    reminderSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

interviewSchema.index({ user: 1, scheduledAt: 1 }); // upcoming/past lists
interviewSchema.index({ user: 1, application: 1 });

interviewSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.user;
    delete ret.reminderSentAt;
    return ret;
  },
});

export const Interview = mongoose.model('Interview', interviewSchema);
