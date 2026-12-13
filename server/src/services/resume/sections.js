import { toLines } from './text.js';

const HEADINGS = {
  summary: ['summary', 'professional summary', 'career summary', 'objective', 'career objective', 'profile', 'about me', 'about'],
  education: ['education', 'academic background', 'academics', 'educational qualifications', 'academic qualifications', 'education and certifications', 'academic details'],
  experience: ['experience', 'work experience', 'professional experience', 'internships', 'internship experience', 'internship', 'employment history', 'employment', 'work history', 'industrial experience', 'relevant experience', 'internships and experience', 'experience and internships', 'training and internships'],
  projects: ['projects', 'academic projects', 'personal projects', 'key projects', 'technical projects', 'selected projects', 'project work', 'projects and experience'],
  skills: ['skills', 'technical skills', 'key skills', 'core competencies', 'skills and tools', 'technologies', 'tech stack', 'skills summary', 'core skills', 'it skills', 'technical proficiency', 'skills and technologies'],
  certifications: ['certifications', 'certificates', 'licenses and certifications', 'courses', 'training', 'certifications and courses'],
  achievements: ['achievements', 'awards', 'honors', 'honours', 'accomplishments', 'awards and achievements', 'achievements and awards', 'achievements and certifications'],
  activities: ['extracurricular activities', 'extracurriculars', 'extra curricular activities', 'leadership', 'positions of responsibility', 'activities', 'volunteering', 'volunteer experience', 'co-curricular activities', 'responsibilities'],
};

const LOOKUP = new Map(Object.entries(HEADINGS).flatMap(([name, list]) => list.map((h) => [h, name])));

/** "Technical Skills:" and "TECHNICAL SKILLS" both become "technical skills". */
const headingKey = (line) =>
  line
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function sectionOf(line) {
  if (line.length > 45 || line.split(/\s+/).length > 6) return null;
  return LOOKUP.get(headingKey(line)) ?? null;
}

/**
 * Splits resume lines into sections. `header` holds everything before the first heading
 * (usually the name and contact details).
 */
export function splitSections(text) {
  const lines = toLines(text);
  const blocks = {};
  const header = [];
  let current = null;

  for (const line of lines) {
    const name = sectionOf(line);
    if (name) {
      current = name;
      blocks[current] ??= [];
    } else if (current) {
      blocks[current].push(line);
    } else {
      header.push(line);
    }
  }
  return { lines, header, blocks, found: Object.keys(blocks) };
}
