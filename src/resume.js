// All site copy lives here. Edit this file to update the portfolio; the 3D
// panels and the plain-text version are both generated from it.

export const me = {
  name: 'Landen Morse',
  tagline: 'High school senior. Future computer engineer.',
  place: 'Modesto, CA',
  // Kept in two pieces so the address never appears whole in the shipped HTML.
  email: ['landen.s.morse', 'gmail.com'],
  github: 'https://github.com/LandenMorse',
};

/**
 * id      also the URL hash (#johncad) and the key of the 3D exhibit in exhibits.js
 * label   short name on the tag floating over the exhibit
 * object  what the visitor is looking at
 */
export const stops = [
  {
    id: 'education', label: 'Education', object: 'The Graduate Tiki',
    title: 'Ripon High School', meta: 'Ripon, CA. Graduating May 2027',
    lead: 'Intended major: Computer Engineering. AP Scholar with Distinction.',
    stats: [['4.35', 'weighted GPA'], ['3.95', 'unweighted GPA']],
    points: [
      'AP Computer Science A, AP Calculus BC, AP Precalculus, AP Statistics, AP Physics 1 and AP Chemistry',
      'AP Physics C: Electricity and Magnetism by self-study, because my school does not offer it',
      'Dual enrollment at Modesto Junior College: HIST 101 and 102 (A, A)',
    ],
  },
  {
    id: 'johncad', label: 'JohnCad', object: 'Sunken 3D printer',
    title: 'JohnCad', meta: 'Automated 3D printing system. 2026 to present',
    lead: 'The system Ripon High uses to run 8 3D printers. Students upload models, teachers approve them, and jobs are sliced, queued and printed automatically.',
    stats: [['8', 'printers'], ['7,000+', 'lines of Python'], ['230+', 'automated tests']],
    points: [
      'When school IT blocked an open port, I split it into a two-Pi system so IT only had to approve one domain. It was approved immediately.',
      'Replaced manual slicing and USB transfers with one-click printing for a 26-student engineering class',
      'Open source, with nightly backups, full documentation and setup scripts so teachers can deploy it without help',
    ],
    tags: ['Python', 'Django', 'Raspberry Pi'],
    links: [['View the code', 'https://github.com/LandenMorse/JohnCad']],
  },
  {
    id: 'wobble-town', label: 'Wobble Town', object: 'Town in a bubble',
    title: 'Wobble Town', meta: 'Multiplayer browser game, team of 3. 2026 to present',
    lead: 'A multiplayer town with 10+ minigames that runs in the browser on desktops, Chromebooks and phones.',
    stats: [['46', 'peak players'], ['10+', 'minigames'], ['$50+', 'generated']],
    points: [
      'Designed a unit animation framework and a Python (Blender) modeling pipeline for the Wobble Defense minigame, plus new units and their mechanics',
      'Review and merge pull requests in a GitHub workflow with CI, automated tests and weekly releases',
      'Ran parallel agent sessions (Claude Code, Blender MCP) to design, model and ship units, reviewing and merging 12 agent pull requests',
    ],
    tags: ['TypeScript', 'three.js', 'Blender', 'Cloudflare Workers'],
    links: [['Play it', 'https://wobble-town-server.beaurossyan7.workers.dev']],
  },
  {
    id: 'h2o-hackathon', label: 'H2O Hackathon', object: 'Treasure chest',
    title: 'H2O Hackathon', meta: 'Overall winner, 2026',
    lead: 'Built a working water supply prediction app in 5 hours and won overall against high school and college teams.',
    stats: [['1st', 'of 58 teams'], ['$6,500', 'prize'], ['5 hrs', 'to build it']],
    points: [
      'The team trained a machine learning model locally to predict Central Valley water supply',
      'I built the mobile app and the FastAPI backend connecting the model to the frontend',
    ],
    tags: ['Python', 'FastAPI', 'React Native', 'ML'],
    links: [['View the team repo', 'https://github.com/JashanMaan28/droughtcast-sj']],
  },
  {
    id: 'billy-bass', label: 'Billy Bass Clock', object: 'A fish that tells time',
    title: 'Billy Bass Clock', meta: 'Electronics build, 2025',
    lead: 'A thrift-store animatronic fish, turned into a working clock.',
    points: [
      'Designed a 555 astable oscillator to keep the beat',
      'Designed an H-bridge motor driver to move the fish',
    ],
    tags: ['555 timer', 'H-bridge'],
    note: 'The clock on this one shows your local time.',
  },
  {
    id: 'freelance', label: 'Freelance', object: 'Beige desktop PC',
    title: 'Freelance Fullstack Developer', meta: 'Modesto, CA. January 2025 to present',
    lead: 'Custom websites for 3 clients, managed end to end: requirements, design, deployment and revisions.',
    stats: [['$1,500+', 'earned'], ['7.4k', 'views in a year'], ['$240', 'saved per year']],
    points: [
      'Built with Django, Next.js and Python backends with AI integration',
      'Migrated clients off GoDaddy to platforms they fully own',
      'Custom interactive features drew 7.4k views in one year',
    ],
    tags: ['Django', 'Next.js', 'Python'],
  },
  {
    id: 'stem-rap', label: 'STEM RAP', object: 'A school of fish',
    title: 'STEM RAP', meta: 'Founder and lead instructor, Ripon Afterschool Program. 2025 to present',
    lead: 'A STEM program for kindergarten through 6th grade that grew from a 32-student pilot.',
    stats: [['150+', 'students at once'], ['3', 'schools'], ['15+', 'volunteers trained']],
    points: [
      'Grew it to a session serving 150+ students at 3 schools at the same time',
      'Wrote lesson plans for LED sculptures and piezoelectric keyboards',
      'Trained high school volunteers to run sessions independently',
    ],
  },
  {
    id: 'teaching', label: 'Engineering TA', object: 'Anglerfish with an LED lure',
    title: "Teacher's Assistant, Intro to Engineering", meta: 'Ripon High School. August 2026 to present',
    lead: 'Co-designed a new 26-student engineering course.',
    points: [
      'Helped set up electrical projects and coached students through soldering and prototyping',
      'Used E&M concepts to calculate circuit component values',
      'Taught the instructor LTspice simulation software',
    ],
    tags: ['LTspice', 'Soldering', 'Circuit design'],
  },
  {
    id: 'skills', label: 'Skills', object: 'Four jellyfish',
    title: 'Technical skills', meta: 'One jellyfish per group',
    groups: [
      ['Languages', ['Python', 'Java', 'C++', 'JavaScript', 'HTML/CSS']],
      ['Frameworks and tools', ['Django', 'FastAPI', 'React Native', 'Next.js', 'Git', 'Raspberry Pi (Linux)', 'Arduino']],
      ['Methods', ['Automated testing', 'Networked systems', 'REST APIs', 'Agentic programming']],
      ['Hardware', ['Circuit design', 'Soldering', 'Circuit simulation', 'Prototyping']],
    ],
    points: [
      'I speak English and Spanish',
      'MJC Business Computer Applications certification (Excel, Word, PowerPoint)',
    ],
  },
  {
    id: 'leadership', label: 'Leadership', object: 'The Many-Humped Serpent',
    title: 'Leadership and activities', meta: 'Clubs, competitions and running',
    points: [
      ['Coding Club President', 'Grew active membership from 6 to 25. Led an 8-member tour of Lawrence Livermore National Laboratory, after which 6 members applied for internships.'],
      ['Science Olympiad', 'Circuit Lab and Codebusters. Team placed 4th of 34 regionally.'],
      ['Math Club Publicity Officer', 'Helped bring the AMC 10/12 to Ripon High for the first time.'],
      ['Academic Decathlon', 'Top team (1 of 3 selected from 35). 1st Overall Essay, Division 1 Honors, San Joaquin County.'],
      ['Varsity Cross Country Captain, Track & Field', 'TVL Scholar-Athlete. 3rd at Sac-Joaquin Section championships in the 4x800m.'],
    ],
  },
  {
    id: 'contact', label: 'Contact', object: 'Message in a bottle',
    title: 'Send a message', meta: 'Modesto, CA',
    lead: 'Email is the best way to reach me.',
    contact: true,
    links: [['GitHub profile', 'https://github.com/LandenMorse']],
  },
];
