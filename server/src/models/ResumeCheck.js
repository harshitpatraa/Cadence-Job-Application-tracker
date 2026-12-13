import mongoose from 'mongoose';

const text = (max) => ({ type: String, trim: true, maxlength: max, default: null });

const resumeCheckSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },
    fileName: text(120),
    fileType: { type: String, enum: ['pdf', 'docx', 'tex', 'txt', 'paste'], required: true },
    pages: { type: Number, default: null },
    // Facts read from LaTeX source (columns, missing Unicode mapping, hidden links); kept so a re-check scores the same way.
    sourceInfo: { type: mongoose.Schema.Types.Mixed, default: null },
    jobTitle: text(120),
    jobDescription: { type: String, maxlength: 10_000, default: null },
    // The extracted resume text is kept so a person can re-check it against another job without uploading again.
    // It is left out of every query unless asked for.
    // Empty when a scanned file had no readable text; the score then explains why.
    resumeText: { type: String, default: '', maxlength: 30_000, select: false },
    score: { type: Number, required: true, min: 0, max: 100 },
    label: { type: String, required: true },
    result: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

resumeCheckSchema.index({ user: 1, createdAt: -1 });

resumeCheckSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.user;
    delete ret.resumeText;
    delete ret.sourceInfo;
    return ret;
  },
});

export const ResumeCheck = mongoose.model('ResumeCheck', resumeCheckSchema);
