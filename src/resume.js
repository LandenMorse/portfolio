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
      'AP Computer Science A, AP Calculus BC, AP Statistics, AP Physics 1 and AP Chemistry',
      'AP Physics C: Electricity and Magnetism by self-study',
      'Dual enrollment at Modesto Junior College: History 101 and 102 (A, A)',
    ],
  },
  {
    id: 'johncad', label: 'JohnCad', object: 'Sunken 3D printer',
    title: 'JohnCad', meta: '3D printing system. August 2026 to present',
    lead: 'The system Ripon High uses to run 8 3D printers for 30 students and 2 teachers. Students upload models, teachers approve them, and jobs are sliced, queued and printed automatically.',
    stats: [['8', 'printers'], ['106', 'prints since November'], ['300+', 'automated tests']],
    points: [
      'Redesigned the network around two Raspberry Pis after IT blocked a port, so only one domain needed approval',
      'Fixed incorrect slicing settings by turning known-good print files into reusable templates teachers can upload',
      'Designed the core data models, directed Claude Code on features and corrected redundant models',
      'Wrote Bash scripts for setup, updates, backups and restores, and maintain the automated tests in CI',
    ],
    tags: ['Python', 'Django', 'Bash'],
    links: [['View the code', 'https://github.com/LandenMorse/JohnCad']],
  },
  {
    id: 'wobble-town', label: 'Wobble Town', object: 'Town in a bubble',
    title: 'Wobble Town', meta: 'Multiplayer browser game, team of 3. 2026 to present',
    lead: 'A multiplayer town with 10+ minigames that runs in the browser on desktops, Chromebooks and phones.',
    stats: [['46', 'peak players'], ['10+', 'minigames'], ['3', 'person team']],
    points: [
      'Found and fixed an exploit that let players submit false scores by moving game results from the browser to the server',
      'Built the Wobble Defense game mode and shared frameworks for the team',
      'Helped introduce a development branch so changes are tested before release',
    ],
    tags: ['TypeScript', 'three.js', 'Cloudflare Workers'],
    links: [['Play it', 'https://wobble-town-server.beaurossyan7.workers.dev']],
  },
  {
    id: 'h2o-hackathon', label: 'H2O Hackathon', object: 'Treasure chest',
    title: 'H2O Hackathon', meta: 'Water supply prediction app. First place, 2026',
    lead: 'Won first of 58 high school and college teams with an app built in 5 hours and demoed live to judges.',
    stats: [['1st', 'of 58 teams'], ['$6,500', 'prize'], ['5 hrs', 'to build it']],
    points: [
      'Built the mobile app and the API for a model predicting reservoir levels from snowpack and precipitation',
    ],
    tags: ['Python', 'FastAPI', 'React Native'],
    links: [['View the team repo', 'https://github.com/JashanMaan28/droughtcast-sj']],
  },
  {
    id: 'billy-bass', label: 'Billy Bass Clock', object: 'A fish that tells time',
    title: 'Billy Bass Clock', meta: 'Electronics build, 2025',
    lead: 'A thrift-store animatronic fish, turned into a working clock.',
    points: [
      'Designed a 555 timer oscillator to keep the beat',
      'Designed an H-bridge motor driver to move the fish',
    ],
    tags: ['555 timer', 'H-bridge'],
    note: 'The clock on this one shows your local time.',
  },
  {
    id: 'freelance', label: 'Freelance', object: 'Beige desktop PC',
    title: 'Freelance Web Developer', meta: 'Modesto, CA. January 2025 to present',
    lead: 'Built and deployed websites for 3 clients, managing each from requirements to launch.',
    points: [
      'Hand-coded a Django website from scratch and deployed it with Docker on DigitalOcean',
    ],
    tags: ['Django', 'Docker', 'DigitalOcean'],
  },
  {
    id: 'stem-rap', label: 'STEM RAP', object: 'A school of fish',
    title: 'STEM RAP', meta: 'Founder and lead instructor, Ripon Afterschool Program. 2025 to present',
    lead: 'A STEM program for kindergarten through 6th grade that grew from a 32-student pilot.',
    stats: [['150+', 'students'], ['3', 'schools'], ['15+', 'volunteers trained']],
    points: [
      'Grew it to 150+ students at 3 schools',
      'Taught engineering using demos I built, including a Morse code LED robot and a browser catapult game',
      'Trained 15+ volunteers to teach',
    ],
  },
  {
    id: 'teaching', label: 'Engineering TA', object: 'Anglerfish with an LED lure',
    title: "Teacher's Assistant, Intro to Engineering", meta: 'Ripon High School. August 2026 to present',
    lead: 'Helped design a 26-student engineering course.',
    points: [
      'Coach students through soldering and prototyping',
      'Taught the instructor LTspice simulation',
    ],
    tags: ['LTspice', 'Soldering', 'Prototyping'],
  },
  {
    id: 'skills', label: 'Skills', object: 'Four jellyfish',
    title: 'Technical skills', meta: 'One jellyfish per group',
    groups: [
      ['Languages', ['Python', 'JavaScript/TypeScript', 'Java', 'C++', 'Bash', 'HTML/CSS']],
      ['Frameworks', ['Django', 'FastAPI', 'React Native', 'three.js']],
      ['Tools', ['Git', 'Linux', 'Docker', 'Automated testing', 'CI', 'Claude Code']],
      ['Hardware', ['Arduino', 'Circuit design', 'LTspice', 'Soldering', 'Prototyping']],
    ],
    points: [
      'I speak English and Spanish',
    ],
  },
  {
    id: 'leadership', label: 'Leadership', object: 'The Many-Humped Serpent',
    title: 'Leadership and activities', meta: 'Clubs, competitions and running',
    points: [
      ['Coding Club President', 'Member since 2023, president since 2026. Grew consistent membership from 6 to 25 through outreach and custom-coded game invitations. Lead meetings where members demo projects, and helped promote and attended a club tour of Lawrence Livermore National Laboratory.'],
      ['Science Olympiad', 'Team placed 4th of 34 regionally.'],
      ['Math Club Publicity Officer', 'Helped bring the AMC 10/12 to Ripon High for the first time.'],
      ['Academic Decathlon', '1st Overall Essay, San Joaquin County.'],
      ['Varsity Cross Country', 'Team captain.'],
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
