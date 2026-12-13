import { escapeRegex } from './text.js';

// canonical name, category, aliases. An alias that starts with "!" is matched case-sensitively.
const ENTRIES = [
  // languages
  ['JavaScript', 'Languages', ['javascript', 'js', 'ecmascript', 'es6']],
  ['TypeScript', 'Languages', ['typescript', 'ts']],
  ['Python', 'Languages', ['python', 'python3']],
  ['Java', 'Languages', ['java']],
  ['C++', 'Languages', ['c++', 'cpp']],
  ['C', 'Languages', ['c programming', 'c language', 'c/c++']],
  ['C#', 'Languages', ['c#', 'csharp']],
  ['Go', 'Languages', ['golang']],
  ['Rust', 'Languages', ['rust']],
  ['Kotlin', 'Languages', ['kotlin']],
  ['Swift', 'Languages', ['swift']],
  ['PHP', 'Languages', ['php']],
  ['Ruby', 'Languages', ['ruby', 'ruby on rails']],
  ['SQL', 'Languages', ['sql']],
  ['Dart', 'Languages', ['dart']],
  ['Scala', 'Languages', ['scala']],
  ['Bash', 'Languages', ['bash', 'shell scripting']],
  // front end
  ['React', 'Front end', ['react', 'react.js', 'reactjs']],
  ['Next.js', 'Front end', ['next.js', 'nextjs']],
  ['Angular', 'Front end', ['angular', 'angularjs']],
  ['Vue', 'Front end', ['vue', 'vue.js', 'vuejs']],
  ['HTML', 'Front end', ['html', 'html5']],
  ['CSS', 'Front end', ['css', 'css3']],
  ['Tailwind CSS', 'Front end', ['tailwind', 'tailwindcss', 'tailwind css']],
  ['Bootstrap', 'Front end', ['bootstrap']],
  ['Redux', 'Front end', ['redux', 'redux toolkit']],
  ['Sass', 'Front end', ['sass', 'scss']],
  ['Responsive Design', 'Front end', ['responsive design', 'responsive web design']],
  // back end
  ['Node.js', 'Back end', ['node.js', 'nodejs', 'node js', 'node']],
  ['Express', 'Back end', ['express', 'express.js', 'expressjs']],
  ['Spring Boot', 'Back end', ['spring boot', 'springboot']],
  ['Spring', 'Back end', ['spring framework', 'spring mvc']],
  ['Django', 'Back end', ['django']],
  ['Flask', 'Back end', ['flask']],
  ['FastAPI', 'Back end', ['fastapi']],
  ['.NET', 'Back end', ['.net', 'dotnet', 'asp.net']],
  ['REST APIs', 'Back end', ['rest api', 'rest apis', 'restful', 'rest services', '!REST']],
  ['GraphQL', 'Back end', ['graphql']],
  ['Microservices', 'Back end', ['microservice', 'microservices']],
  ['WebSockets', 'Back end', ['websocket', 'websockets', 'socket.io']],
  ['Authentication', 'Back end', ['authentication', 'authorization', 'jwt', 'oauth', 'oauth2']],
  // databases
  ['MongoDB', 'Databases', ['mongodb', 'mongo', 'mongoose']],
  ['MySQL', 'Databases', ['mysql']],
  ['PostgreSQL', 'Databases', ['postgresql', 'postgres']],
  ['SQLite', 'Databases', ['sqlite']],
  ['Redis', 'Databases', ['redis']],
  ['Firebase', 'Databases', ['firebase', 'firestore']],
  ['DynamoDB', 'Databases', ['dynamodb']],
  ['Elasticsearch', 'Databases', ['elasticsearch']],
  ['Oracle', 'Databases', ['oracle']],
  ['Database Design', 'Databases', ['database design', 'schema design', 'data modeling', 'data modelling']],
  // cloud and devops
  ['Docker', 'Cloud and DevOps', ['docker', 'containerization', 'containers']],
  ['Kubernetes', 'Cloud and DevOps', ['kubernetes', 'k8s']],
  ['AWS', 'Cloud and DevOps', ['aws', 'amazon web services', 'ec2', 's3']],
  ['Azure', 'Cloud and DevOps', ['azure']],
  ['Google Cloud', 'Cloud and DevOps', ['gcp', 'google cloud']],
  ['CI/CD', 'Cloud and DevOps', ['ci/cd', 'cicd', 'ci cd', 'ci pipeline', 'ci pipelines', 'cd pipeline', 'continuous integration', 'continuous delivery', 'continuous deployment']],
  ['GitHub Actions', 'Cloud and DevOps', ['github actions']],
  ['Jenkins', 'Cloud and DevOps', ['jenkins']],
  ['Terraform', 'Cloud and DevOps', ['terraform']],
  ['Linux', 'Cloud and DevOps', ['linux', 'unix']],
  ['Nginx', 'Cloud and DevOps', ['nginx']],
  ['Git', 'Cloud and DevOps', ['git', 'version control']],
  ['GitHub', 'Cloud and DevOps', ['github']],
  ['GitLab', 'Cloud and DevOps', ['gitlab']],
  // computer science
  ['Data Structures', 'Computer science', ['data structures', 'data structure', 'dsa', 'data structures and algorithms']],
  ['Algorithms', 'Computer science', ['algorithms', 'algorithm', 'problem solving', 'problem-solving']],
  ['OOP', 'Computer science', ['oop', 'oops', 'object oriented', 'object-oriented', 'object oriented programming']],
  ['Operating Systems', 'Computer science', ['operating systems', 'operating system']],
  ['DBMS', 'Computer science', ['dbms', 'database management']],
  ['Computer Networks', 'Computer science', ['computer networks', 'networking']],
  ['System Design', 'Computer science', ['system design', 'low level design', 'high level design']],
  ['Design Patterns', 'Computer science', ['design patterns']],
  ['Multithreading', 'Computer science', ['multithreading', 'concurrency', 'multi-threading']],
  // testing
  ['Jest', 'Testing', ['jest']],
  ['JUnit', 'Testing', ['junit']],
  ['Mocha', 'Testing', ['mocha', 'chai']],
  ['Cypress', 'Testing', ['cypress']],
  ['Selenium', 'Testing', ['selenium']],
  ['Postman', 'Testing', ['postman']],
  ['Unit Testing', 'Testing', ['unit testing', 'unit tests', 'unit test', 'integration tests', 'integration testing', 'test automation', 'tdd', 'automated tests']],
  // data and ML
  ['Machine Learning', 'Data and ML', ['machine learning', 'ml']],
  ['Deep Learning', 'Data and ML', ['deep learning']],
  ['TensorFlow', 'Data and ML', ['tensorflow']],
  ['PyTorch', 'Data and ML', ['pytorch']],
  ['Pandas', 'Data and ML', ['pandas']],
  ['NumPy', 'Data and ML', ['numpy']],
  ['scikit-learn', 'Data and ML', ['scikit-learn', 'sklearn']],
  ['NLP', 'Data and ML', ['nlp', 'natural language processing']],
  ['Data Analysis', 'Data and ML', ['data analysis', 'data analytics']],
  ['Power BI', 'Data and ML', ['power bi', 'powerbi']],
  ['Tableau', 'Data and ML', ['tableau']],
  ['Excel', 'Data and ML', ['excel']],
  // ways of working
  ['Agile', 'Ways of working', ['agile', 'scrum', 'kanban']],
  ['Jira', 'Ways of working', ['jira']],
  ['Code Review', 'Ways of working', ['code review', 'code reviews', 'pull request', 'pull requests']],
];

const boundaryStart = '(?<![A-Za-z0-9+#])';
const boundaryEnd = '(?![A-Za-z0-9+#])';

function compile(alias) {
  const caseSensitive = alias.startsWith('!');
  const text = caseSensitive ? alias.slice(1) : alias;
  // Spaces in an alias also match hyphens and repeated whitespace ("object-oriented").
  const body = escapeRegex(text).replace(/\\? /g, '[\\s-]+');
  return new RegExp(`${boundaryStart}${body}${boundaryEnd}`, caseSensitive ? 'g' : 'gi');
}

export const SKILLS = ENTRIES.map(([name, category, aliases]) => ({
  name,
  category,
  aliases,
  patterns: [...new Set(aliases)].map(compile), // aliases only: a name like "Go" or "Spring" is also an ordinary word
}));

const CATEGORY_BY_NAME = Object.fromEntries(SKILLS.map((s) => [s.name, s.category]));
export const skillCategory = (name) => CATEGORY_BY_NAME[name];

/** Every word that belongs to a known skill, so the job-description scan does not report "node" twice. */
export const SKILL_TOKENS = new Set(
  SKILLS.flatMap((s) => [s.name, ...s.aliases]).flatMap((a) => a.replace('!', '').toLowerCase().split(/[\s/]+/))
);

/** Counts how often each known skill appears in the text. Returns a Map of skill name to count. */
export function findSkills(text) {
  const found = new Map();
  for (const skill of SKILLS) {
    let count = 0;
    for (const pattern of skill.patterns) {
      pattern.lastIndex = 0;
      count += (text.match(pattern) ?? []).length;
    }
    if (count > 0) found.set(skill.name, count);
  }
  return found;
}
